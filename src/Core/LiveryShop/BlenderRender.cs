using System.Diagnostics;
using System.IO;
using System.Text.Json;
using System.Text.Json.Nodes;
using Core.Services;
using Microsoft.Win32;

namespace Core.LiveryShop;

internal sealed record BlenderInstall(string Exe, Version Version);

internal static class BlenderRender
{
    public const string SceneKey = "showroom-scene";
    public static readonly Version Minimum = new(4, 2);
    private const string ScriptResource = "blender-render.py";

    private static BlenderInstall? _found;
    private static Version? _tooOld;
    private static Task? _search;
    private static int _busy;

    public static Version? TooOld => _tooOld;

    public static bool Busy => Volatile.Read(ref _busy) != 0;

    public static async Task<BlenderInstall?> FindAsync()
    {
        if (_found is not null && File.Exists(_found.Exe)) return _found;
        _search ??= SearchAsync();
        try { await _search; }
        finally { _search = null; }
        return _found;
    }

    private static async Task SearchAsync()
    {
        _found = null;
        _tooOld = null;
        foreach (var exe in Candidates().Distinct(StringComparer.OrdinalIgnoreCase))
        {
            if (!Exists(exe)) continue;
            if (await VersionOf(exe) is not { } version) continue;
            if (version >= Minimum) { _found = new BlenderInstall(exe, version); return; }
            if (_tooOld is null || version > _tooOld) _tooOld = version;
        }
    }

    private static bool Exists(string path)
    {
        try { return File.Exists(path); }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or ArgumentException) { return false; }
    }

    private static IEnumerable<string> Candidates()
    {
        var found = new List<string>();
        void Add(Func<string> path)
        {
            try { found.Add(path()); }
            catch (Exception ex) when (ex is ArgumentException or IOException or UnauthorizedAccessException or System.Security.SecurityException) { }
        }
        foreach (var root in new[] { Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86) })
        {
            if (root.Length == 0) continue;
            string foundation = Path.Combine(root, "Blender Foundation");
            try
            {
                if (Directory.Exists(foundation))
                    foreach (var dir in Directory.EnumerateDirectories(foundation).OrderByDescending(d => d, StringComparer.OrdinalIgnoreCase))
                        Add(() => Path.Combine(dir, "blender.exe"));
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { }
        }
        Add(() => Registry.GetValue(@"HKEY_CURRENT_USER\Software\Valve\Steam", "SteamPath", null) is string steam
            ? Path.Combine(steam.Replace('/', '\\'), "steamapps", "common", "Blender", "blender.exe")
            : "");
        foreach (var dir in (Environment.GetEnvironmentVariable("PATH") ?? "").Split(';', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
            Add(() => Path.Combine(dir, "blender.exe"));
        string apps = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Microsoft", "WindowsApps");
        Add(() => Path.Combine(apps, "blender-launcher.exe"));
        Add(() => Path.Combine(apps, "blender.exe"));
        return found.Where(p => p.Length > 0);
    }

    private static async Task<Version?> VersionOf(string exe)
    {
        string file = Path.Combine(Path.GetTempPath(), "livrea-blender-" + Guid.NewGuid().ToString("N") + ".txt");
        try
        {
            string code = "import bpy;open(r'" + file.Replace("'", "") + "','w').write('%d.%d' % bpy.app.version[:2])";
            if (!await RunAsync(exe, ["-b", "--factory-startup", "--python-expr", code], TimeSpan.FromSeconds(90), null, CancellationToken.None)) return null;
            for (int i = 0; i < 20 && !File.Exists(file); i++) await Task.Delay(250);
            return File.Exists(file) && Version.TryParse(File.ReadAllText(file).Trim(), out var v) ? v : null;
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { return null; }
        finally { TryDelete(file); }
    }

    private static async Task<bool> RunAsync(string exe, string[] args, TimeSpan limit, Action? tick, CancellationToken token)
    {
        if (!External.Allowed("Blender")) return false;
        var info = new ProcessStartInfo(exe) { UseShellExecute = false, CreateNoWindow = true, WindowStyle = ProcessWindowStyle.Hidden };
        foreach (var a in args) info.ArgumentList.Add(a);
        Process? process;
        try { process = Process.Start(info); }
        catch (Exception ex) when (ex is System.ComponentModel.Win32Exception or InvalidOperationException or IOException) { return false; }
        if (process is null) return false;
        using (process)
        {
            using var stop = CancellationTokenSource.CreateLinkedTokenSource(token);
            stop.CancelAfter(limit);
            try
            {
                while (!process.HasExited)
                {
                    tick?.Invoke();
                    await Task.Delay(500, stop.Token);
                }
                tick?.Invoke();
                return true;
            }
            catch (OperationCanceledException)
            {
                try { process.Kill(entireProcessTree: true); }
                catch (Exception ex) when (ex is InvalidOperationException or System.ComponentModel.Win32Exception) { }
                throw;
            }
        }
    }

    public static async Task<byte[]> RenderAsync(BlenderInstall blender, JsonElement job, byte[] car, byte[] scene, byte[] livery, Action<string> status, CancellationToken token)
    {
        if (Interlocked.Exchange(ref _busy, 1) != 0) throw new InvalidOperationException("Blender is already rendering a picture.");
        string dir = Path.Combine(Path.GetTempPath(), "Livrea render " + Guid.NewGuid().ToString("N")[..8]);
        try
        {
            Directory.CreateDirectory(dir);
            string carPath = Path.Combine(dir, "car.glb"), scenePath = Path.Combine(dir, "scene.blend"), liveryPath = Path.Combine(dir, "livery.png");
            string scriptPath = Path.Combine(dir, "render.py"), jobPath = Path.Combine(dir, "job.json"), output = Path.Combine(dir, "render.png"), statusPath = Path.Combine(dir, "status.txt");
            await File.WriteAllBytesAsync(carPath, LabelMaterials(car), token);
            await File.WriteAllBytesAsync(scenePath, scene, token);
            await File.WriteAllBytesAsync(liveryPath, livery, token);
            await File.WriteAllTextAsync(scriptPath, Script(), token);
            var node = JsonNode.Parse(job.GetRawText()) as JsonObject ?? throw new InvalidOperationException("The render settings were unreadable.");
            node["car"] = carPath;
            node["livery"] = liveryPath;
            node["output"] = output;
            node["status"] = statusPath;
            node["width"] = Math.Clamp(node["width"]?.GetValue<int>() ?? 1920, 64, 7680);
            node["height"] = Math.Clamp(node["height"]?.GetValue<int>() ?? 1080, 64, 4320);
            node["samples"] = Math.Clamp(node["samples"]?.GetValue<int>() ?? 128, 1, 4096);
            await File.WriteAllTextAsync(jobPath, node.ToJsonString(), token);
            string last = "";
            void Tick()
            {
                try
                {
                    string now = File.Exists(statusPath) ? File.ReadAllText(statusPath).Trim() : "";
                    if (now.Length == 0 || now == last) return;
                    last = now;
                    status(now);
                }
                catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { }
            }
            if (!await RunAsync(blender.Exe, ["-b", scenePath, "--python", scriptPath, "--", jobPath], TimeSpan.FromMinutes(30), Tick, token))
                throw new InvalidOperationException("Blender couldn't be started.");
            for (int i = 0; i < 20 && !File.Exists(output) && !last.StartsWith("error", StringComparison.Ordinal); i++) { await Task.Delay(250, token); Tick(); }
            if (File.Exists(output)) return await File.ReadAllBytesAsync(output, token);
            throw new InvalidOperationException(last.StartsWith("error", StringComparison.Ordinal)
                ? "Blender stopped with an error: " + last[5..].Trim()
                : "Blender closed without making the picture.");
        }
        finally
        {
            for (int i = 0; i < 10; i++)
            {
                try { if (Directory.Exists(dir)) Directory.Delete(dir, recursive: true); break; }
                catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { await Task.Delay(500, CancellationToken.None); }
            }
            Volatile.Write(ref _busy, 0);
        }
    }

    internal static byte[] LabelMaterials(byte[] glb)
    {
        if (glb.Length < 20 || BitConverter.ToUInt32(glb, 0) != 0x46546C67 || BitConverter.ToUInt32(glb, 16) != 0x4E4F534A) return glb;
        int jsonLength = BitConverter.ToInt32(glb, 12);
        if (jsonLength <= 0 || 20 + jsonLength > glb.Length) return glb;
        if (JsonNode.Parse(glb.AsSpan(20, jsonLength)) is not JsonObject root || root["materials"] is not JsonArray materials) return glb;
        for (int i = 0; i < materials.Count; i++)
            if (materials[i] is JsonObject material) material["name"] = "livrea_m" + i.ToString(System.Globalization.CultureInfo.InvariantCulture);
        byte[] json = System.Text.Encoding.UTF8.GetBytes(root.ToJsonString());
        int padded = (json.Length + 3) & ~3;
        int rest = glb.Length - 20 - jsonLength;
        var result = new byte[20 + padded + rest];
        Array.Copy(glb, result, 12);
        BitConverter.GetBytes(result.Length).CopyTo(result, 8);
        BitConverter.GetBytes(padded).CopyTo(result, 12);
        BitConverter.GetBytes(0x4E4F534A).CopyTo(result, 16);
        json.CopyTo(result, 20);
        for (int i = 20 + json.Length; i < 20 + padded; i++) result[i] = 0x20;
        Array.Copy(glb, 20 + jsonLength, result, 20 + padded, rest);
        return result;
    }

    private static string Script()
    {
        using var stream = typeof(BlenderRender).Assembly.GetManifestResourceStream(ScriptResource) ?? throw new InvalidOperationException("The Blender script is missing from this build.");
        using var reader = new StreamReader(stream);
        return reader.ReadToEnd();
    }

    private static void TryDelete(string file)
    {
        try { File.Delete(file); }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { }
    }
}
