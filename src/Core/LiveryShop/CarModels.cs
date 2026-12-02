using System.IO;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Core.Config;
using Core.Services;

namespace Core.LiveryShop;

internal enum CarModelState { NotDownloaded, Downloaded, UpdateAvailable, Downloading }

internal sealed class DownloadStoppedException() : TaskCanceledException("The download was stopped.");

internal static class CarModels
{
    public const string ReleaseTag = "graphica-models";
    public const string ShowroomKey = "showroom";
    private const string IndexName = "installed.json";

    private static string BaseUrl => $"https://github.com/{UpdateService.Repository}/releases/download/{ReleaseTag}/";

    public static string Folder => Path.Combine(ConfigStore.Folder, "models");

    private static byte[]? _key;
    private static bool _keyRead;
    private static Dictionary<string, string>? _installed;
    private static readonly Dictionary<string, (long Done, long Total)> _progress = new(StringComparer.OrdinalIgnoreCase);
    private static Task? _refresh;
    private static DateTime _refreshedUtc;

    public static IReadOnlyList<CarModelEntry> Catalog { get; private set; } = Array.Empty<CarModelEntry>();

    public static string? CatalogError { get; private set; }

    public static bool Checked { get; private set; }

    public static event Action? Changed;

    public static event Action<string, long, long>? Progress;

    public static bool Supported => Key is not null || _demo;

    private static bool _demo;

    private static Dictionary<string, string>? _projectFiles;

    private static string? ProjectModels()
    {
        if (ScreenshotRunner.Active || MonkeyRunner.Active || ControlSweep.Active || PerfProbe.File is not null) return null;
        for (var dir = new DirectoryInfo(AppContext.BaseDirectory); dir is not null; dir = dir.Parent)
        {
            string models = Path.Combine(dir.FullName, "models");
            if (Directory.Exists(Path.Combine(dir.FullName, "src", "Graphica")) && Directory.Exists(models)) return models;
        }
        return null;
    }

    private static bool UseProjectModels()
    {
        if (ProjectModels() is not { } models) return false;
        string variants = Path.Combine(models, VariantFolder);
        var labels = File.Exists(Path.Combine(variants, LabelFile)) ? ParseLabels(File.ReadAllLines(Path.Combine(variants, LabelFile))) : new(StringComparer.OrdinalIgnoreCase);
        var files = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        foreach (var (folder, variant) in new[] { (models, false), (variants, true) })
        {
            if (!Directory.Exists(folder)) continue;
            foreach (var glb in Directory.EnumerateFiles(folder, "*.glb"))
            {
                string key = Path.GetFileNameWithoutExtension(glb);
                if (CarModelPack.IsKey(key) && variant == (CarModelPack.Split(key).Variant is not null)) files[key] = glb;
            }
        }
        if (SceneSource(models) is { } scene) files[BlenderRender.SceneKey] = scene;
        if (files.Count == 0) return false;
        _demo = true;
        _projectFiles = files;
        Catalog = files.Select(f => new CarModelEntry(f.Key, CarModelPack.FileFor(f.Key), new FileInfo(f.Value).Length, new string('0', 64), 1, labels.GetValueOrDefault(f.Key))).ToList();
        _installed = files.Keys.ToDictionary(k => k, _ => new string('0', 64), StringComparer.OrdinalIgnoreCase);
        Checked = true;
        return true;
    }

    private static void UseDemo()
    {
        _demo = true;
        string Hash(int n) => new((char)('a' + n), 64);
        var cars = new (string Key, double Mb, string? Label)[] { ("acuransxevo22gt3", 9.9, null), ("amvantageevogt3", 7.4, null), ("bmwm4gt3", 11.2, null), ("ferrari296gt3", 12.8, null), ("mx5 mx52016", 4.1, null), ("porsche992rgt3", 10.6, null),("stockcars fordmustang2022", 61.2, "Intermediate"), ("stockcars fordmustang2022.superspeedway", 62.4, null), ("stockcars fordmustang2022.short track", 59.8, null), ("acuraarx06gtp", 38.2, null), ("bmwlmdh", 41.5, null), ("cadillacvseriesrgtp", 39.7, null), ("ferrari499p", 40.1, null), ("porsche963gtp", 42.3, null), ("dallarap217", 27.4, null), ("bmwm8gte", 22.6, null), ("porsche991rsr", 19.8, null), ("audir8lmsevo2gt3", 11.9, null), ("chevyvettez06rgt3", 13.4, null), ("fordmustanggt3", 12.1, null), ("lamborghinievogt3", 10.8, null), ("mclaren720sgt3", 11.5, null), ("mercedesamgevogt3", 12.6, null), ("amvantagegt4", 8.3, null), ("bmwm4gt4", 9.1, null), ("porsche718gt4", 7.7, null), ("hyundaielantracn7", 6.2, null), ("porsche992cup", 9.4, null), ("toyotagr86", 5.6, null), ("dallarair18", 18.9, null), ("formulair04", 8.8, null), ("superformulasf23 honda", 16.3, null), ("mercedesw13", 24.1, null), ("stockcars toyotacamry2022", 58.6, null), ("trucks silverado2019", 31.2, null), ("latemodel2023", 14.7, null), ("dirtsprint winged 410", 12.9, null), ("dirtlatemodel 438", 13.3, null), ("subaruwrxsti", 9.7, null), ("astonmartin dbr9", 15.4, null) };
        Catalog = cars.Select((c, i) => new CarModelEntry(c.Key, CarModelPack.FileFor(c.Key), (long)(c.Mb * 1048576), Hash(i), 1, c.Label)).ToList();
        _installed = new(StringComparer.OrdinalIgnoreCase) { [Catalog[0].Key] = Catalog[0].Sha256, [Catalog[6].Key] = Hash(20), [Catalog[4].Key] = Catalog[4].Sha256, [Catalog[8].Key] = Catalog[8].Sha256 };
        Checked = true;
    }

    private static byte[]? Key
    {
        get
        {
            if (_keyRead) return _key;
            _keyRead = true;
            _key = ReadKey();
            return _key;
        }
    }

    private static Func<byte[]?>? _secret;

    public static void UseSecret(Func<byte[]?> secret)
    {
        _secret = secret;
        _keyRead = false;
    }

    private static byte[]? ReadKey()
    {
        if (_secret?.Invoke() is not { Length: > 0 } secret) return null;
        try { return CarModelPack.DeriveKey(secret); }
        finally { CryptographicOperations.ZeroMemory(secret); }
    }

    private static (IReadOnlyList<CarModelEntry> For, Dictionary<string, CarModelEntry> Map)? _byKey;

    public static CarModelEntry? Find(string key)
    {
        var list = Catalog;
        var cache = _byKey;
        if (cache is null || !ReferenceEquals(cache.Value.For, list))
        {
            var map = new Dictionary<string, CarModelEntry>(StringComparer.OrdinalIgnoreCase);
            foreach (var entry in list) map.TryAdd(entry.Key, entry);
            cache = (list, map);
            _byKey = cache;
        }
        return cache.Value.Map.TryGetValue(key, out var found) ? found : null;
    }

    private static readonly object IndexGate = new();

    private static Dictionary<string, string> Installed
    {
        get { lock (IndexGate) return _installed ??= LoadIndex(); }
    }

    private static Dictionary<string, string> LoadIndex()
    {
        var map = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        try
        {
            if (Directory.Exists(Folder))
                foreach (string leftover in Directory.EnumerateFiles(Folder, "*.download"))
                    try { File.Delete(leftover); }
                    catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { }
            string path = Path.Combine(Folder, IndexName);
            if (!File.Exists(path)) return map;
            foreach (var (key, hash) in JsonSerializer.Deserialize<Dictionary<string, string>>(File.ReadAllText(path)) ?? new())
                if (CarModelPack.IsKey(key) && File.Exists(PackPath(key))) map[key] = hash;
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or JsonException) { }
        return map;
    }

    private static void SaveIndex()
    {
        Directory.CreateDirectory(Folder);
        string path = Path.Combine(Folder, IndexName);
        string json;
        lock (IndexGate) json = JsonSerializer.Serialize(Installed);
        File.WriteAllText(path + ".tmp", json);
        File.Move(path + ".tmp", path, overwrite: true);
    }

    private static string PackPath(string key) => Path.Combine(Folder, CarModelPack.FileFor(key));

    public static CarModelState StateOf(string key)
    {
        if (_progress.ContainsKey(key)) return CarModelState.Downloading;
        if (!Installed.TryGetValue(key, out var hash)) return CarModelState.NotDownloaded;
        return Find(key) is { } entry && !entry.Sha256.Equals(hash, StringComparison.OrdinalIgnoreCase) ? CarModelState.UpdateAvailable : CarModelState.Downloaded;
    }

    public static bool HasLocal(string key) => Installed.ContainsKey(key) || IsBuiltInRoom(key);

    public static bool IsDownloaded(string key) => Installed.ContainsKey(key);

    private const string RoomResource = "graphica-room";
    private static byte[]? _room;

    private static List<CarModelEntry> WithoutBuiltIn(List<CarModelEntry> list) => list.Where(e => !IsBuiltInRoom(e.Key)).ToList();

    private static bool IsBuiltInRoom(string key) =>
        key.Equals(ShowroomKey, StringComparison.OrdinalIgnoreCase) && Key is not null && System.Reflection.Assembly.GetEntryAssembly()?.GetManifestResourceInfo(RoomResource) is not null;

    public static void ReleaseRoom() => _room = null;

    private static byte[]? BuiltInRoom()
    {
        if (_room is not null) return _room;
        if (Key is not { } secret) return null;
        using var stream = System.Reflection.Assembly.GetEntryAssembly()?.GetManifestResourceStream(RoomResource);
        if (stream is null) return null;
        using var buffer = new MemoryStream();
        stream.CopyTo(buffer);
        return _room = CarModelPack.Open(buffer.ToArray(), secret);
    }

    public static int PackRoom(string glb, string output, TextWriter log)
    {
        if (Key is not { } secret)
        {
            log.WriteLine("This build has no car model key, so the room wasn't packed.");
            return 2;
        }
        if (!File.Exists(glb))
        {
            log.WriteLine($"No room at {glb}.");
            return 1;
        }
        byte[] pack = CarModelPack.Seal(File.ReadAllBytes(glb), secret);
        Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(output))!);
        File.WriteAllBytes(output, pack);
        log.WriteLine($"Room packed: {pack.LongLength / 1048576.0:0.0} MB.");
        return 0;
    }

    public static (long Done, long Total)? ProgressOf(string key) => _progress.TryGetValue(key, out var p) ? p : null;

    public static long SizeOnDisk(string key)
    {
        if (_demo) return HasLocal(key) ? Find(key)?.Size ?? 0 : 0;
        try { return File.Exists(PackPath(key)) ? new FileInfo(PackPath(key)).Length : 0; }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { return 0; }
    }

    public static IEnumerable<string> LocalKeys => Installed.Keys;

    public static Task RefreshAsync(bool demo, bool force = false)
    {
        if (demo && (Key is null || ProjectModels() is not null))
        {
            if (!_demo) { if (!UseProjectModels()) UseDemo(); Changed?.Invoke(); }
            return Task.CompletedTask;
        }
        if (!Supported) return Task.CompletedTask;
        if (_refresh is { IsCompleted: false }) return _refresh;
        if (!force && Checked && DateTime.UtcNow - _refreshedUtc < TimeSpan.FromHours(1)) return Task.CompletedTask;
        _refresh = LoadCatalogAsync(demo);
        return _refresh;
    }

    public static Task RefreshKeepingCachedAsync(bool demo)
    {
        if (demo || !Supported) return RefreshAsync(demo);
        if (Catalog.Count == 0 && Cached() is { } cached) Catalog = WithoutBuiltIn(cached);
        var refresh = RefreshAsync(demo);
        return Catalog.Count > 0 ? Task.CompletedTask : refresh;
    }

    private static async Task LoadCatalogAsync(bool demo)
    {
        if (Catalog.Count == 0 && Cached() is { } cached) Catalog = WithoutBuiltIn(cached);
        try
        {
            string json = await UpdateService.Http.GetStringAsync(BaseUrl + CarModelManifest.FileName);
            string signature = await UpdateService.Http.GetStringAsync(BaseUrl + CarModelManifest.FileName + ".sig");
            if (!CarModelManifest.Trusted(json, signature)) throw new InvalidOperationException("The car model list isn't signed with Graphica's release key.");
            Catalog = WithoutBuiltIn(CarModelManifest.Parse(json));
            CatalogError = null;
            if (!demo)
            {
                try
                {
                    Directory.CreateDirectory(Folder);
                    await File.WriteAllTextAsync(Path.Combine(Folder, CarModelManifest.FileName), json);
                    await File.WriteAllTextAsync(Path.Combine(Folder, CarModelManifest.FileName + ".sig"), signature);
                }
                catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { App.LogError(ex); }
            }
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or InvalidOperationException or JsonException)
        {
            CatalogError = ex is HttpRequestException { StatusCode: System.Net.HttpStatusCode.NotFound }
                ? "No 3D car models are published yet."
                : "The 3D car model list couldn't be loaded: " + ex.Message;
        }
        Checked = true;
        _refreshedUtc = DateTime.UtcNow;
        Changed?.Invoke();
    }

    private static List<CarModelEntry>? Cached()
    {
        try
        {
            string path = Path.Combine(Folder, CarModelManifest.FileName);
            if (!File.Exists(path) || !File.Exists(path + ".sig")) return null;
            string json = File.ReadAllText(path);
            return CarModelManifest.Trusted(json, File.ReadAllText(path + ".sig")) ? CarModelManifest.Parse(json) : null;
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or JsonException) { return null; }
    }

    private static readonly Dictionary<string, Task> _running = new(StringComparer.OrdinalIgnoreCase);
    private static readonly Dictionary<string, CancellationTokenSource> _stops = new(StringComparer.OrdinalIgnoreCase);
    private static bool _batchStopped;

    public static bool AnyDownloading => _progress.Count > 0;

    public static void Stop(string key)
    {
        lock (_running) if (_stops.TryGetValue(key, out var stop)) stop.Cancel();
    }

    public static void StopAll()
    {
        if (Batch is not null) _batchStopped = true;
        lock (_running) foreach (var stop in _stops.Values) stop.Cancel();
    }

    public static Task DownloadAsync(string key, bool demo)
    {
        if (demo) return Task.FromException(new InvalidOperationException("Downloading 3D car models is off in demo mode."));
        lock (_running)
        {
            if (_running.TryGetValue(key, out var running)) return running;
            var task = DownloadOnceAsync(key);
            if (!task.IsCompleted)
            {
                _running[key] = task;
                task.ContinueWith(_ => { lock (_running) _running.Remove(key); }, TaskScheduler.Default);
            }
            return task;
        }
    }

    private static async Task DownloadOnceAsync(string key)
    {
        if (_progress.ContainsKey(key)) return;
        if (Find(key) is not { } entry) throw new InvalidOperationException("There's no 3D model for this car yet.");
        string download = PackPath(key) + ".download";
        using var stop = new CancellationTokenSource();
        lock (_running) _stops[key] = stop;
        _progress[key] = (0, entry.Size);
        Changed?.Invoke();
        try
        {
            Directory.CreateDirectory(Folder);
            using (var response = await UpdateService.Http.GetAsync(BaseUrl + entry.File, HttpCompletionOption.ResponseHeadersRead, stop.Token))
            {
                response.EnsureSuccessStatusCode();
                long total = response.Content.Headers.ContentLength ?? entry.Size;
                await using var source = await response.Content.ReadAsStreamAsync();
                await using var file = File.Create(download);
                var buffer = new byte[81920];
                long done = 0, shown = 0;
                int read;
                using var stall = CancellationTokenSource.CreateLinkedTokenSource(stop.Token);
                stall.CancelAfter(UpdateService.StallTimeout);
                while ((read = await UpdateService.ReadOrStall(source, buffer, stall)) > 0)
                {
                    stall.CancelAfter(UpdateService.StallTimeout);
                    await file.WriteAsync(buffer.AsMemory(0, read));
                    done += read;
                    if (done - shown < 512 * 1024 && done != total) continue;
                    shown = done;
                    _progress[key] = (done, total);
                    Progress?.Invoke(key, done, total);
                }
            }
            string hash;
            await using (var check = File.OpenRead(download))
                hash = Convert.ToHexString(await SHA256.HashDataAsync(check)).ToLowerInvariant();
            if (!hash.Equals(entry.Sha256, StringComparison.OrdinalIgnoreCase))
                throw new InvalidOperationException("The download didn't match the car model list, so it wasn't kept. Try again.");
            File.Move(download, PackPath(key), overwrite: true);
            lock (IndexGate) Installed[key] = hash;
            SaveIndex();
        }
        catch (Exception failure)
        {
            try { File.Delete(download); } catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { }
            if (stop.IsCancellationRequested && failure is not DownloadStoppedException) throw new DownloadStoppedException();
            throw;
        }
        finally
        {
            lock (_running) _stops.Remove(key);
            _progress.Remove(key);
            Changed?.Invoke();
        }
    }

    public static (int Current, int Total)? Batch { get; private set; }

    public static bool Missing(string key) => Find(key) is not null && StateOf(key) is CarModelState.NotDownloaded or CarModelState.UpdateAvailable;

    public static async Task<(int Done, string? FailedKey, string? Error)> DownloadManyAsync(IReadOnlyList<string> keys, bool demo)
    {
        if (Batch is not null) return (0, null, null);
        var queue = keys.Where(Missing).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        if (queue.Count == 0) return (0, null, null);
        int done = 0, tried = 0;
        _batchStopped = false;
        try
        {
            foreach (var key in queue)
            {
                if (_batchStopped) break;
                Batch = (++tried, queue.Count);
                Changed?.Invoke();
                try
                {
                    await DownloadAsync(key, demo);
                    done++;
                }
                catch (DownloadStoppedException)
                {
                }
                catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or IOException or UnauthorizedAccessException or InvalidOperationException)
                {
                    return (done, key, ex.Message);
                }
            }
            return (done, null, null);
        }
        finally
        {
            _batchStopped = false;
            Batch = null;
            Changed?.Invoke();
        }
    }

    public static void Delete(string key)
    {
        if (_progress.ContainsKey(key)) return;
        File.Delete(PackPath(key));
        lock (IndexGate) Installed.Remove(key);
        SaveIndex();
        Changed?.Invoke();
    }

    public static byte[]? Read(string key)
    {
        if (_projectFiles is not null)
        {
            if (!_projectFiles.TryGetValue(key, out var path) || !File.Exists(path)) return null;
            byte[] bytes = File.ReadAllBytes(path);
            return path.EndsWith(".glb", StringComparison.OrdinalIgnoreCase) && ProjectModels() is { } models ? CarPartTags.WithTags(bytes, CarPartTags.PathFor(models, key), markStale: true, out _) : bytes;
        }
        if (IsBuiltInRoom(key)) return BuiltInRoom();
        bool installed;
        lock (IndexGate) installed = Installed.ContainsKey(key);
        if (Key is not { } secret || !CarModelPack.IsKey(key) || !installed) return null;
        return CarModelPack.Open(File.ReadAllBytes(PackPath(key)), secret);
    }

    public static bool CanTag => _projectFiles is not null;

    public static void SaveTags(string key, JsonElement parts)
    {
        if (_projectFiles is null || ProjectModels() is not { } models || !_projectFiles.TryGetValue(key, out var glb) || !glb.EndsWith(".glb", StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("Part tags can only be saved for the project's own models.");
        string path = CarPartTags.PathFor(models, key);
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        var list = CarPartTags.Parse(parts);
        if (list.Count == 0)
        {
            if (File.Exists(path)) File.Delete(path);
            return;
        }
        File.WriteAllText(path + ".tmp", CarPartTags.WriteFile(CarModelPack.Hash(File.ReadAllBytes(glb)), list), new UTF8Encoding(false));
        File.Move(path + ".tmp", path, overwrite: true);
    }

    public static int PackFolder(string source, string output, TextWriter log)
    {
        if (Key is not { } secret)
        {
            log.WriteLine("This build has no car model key, so nothing was packed.");
            return 2;
        }
        Directory.CreateDirectory(output);
        string listPath = Path.Combine(output, CarModelManifest.FileName);
        var old = File.Exists(listPath) ? CarModelManifest.Parse(File.ReadAllText(listPath)) : new List<CarModelEntry>();
        var entries = new List<CarModelEntry>();
        string variants = Path.Combine(source, VariantFolder);
        var labels = ReadLabels(Path.Combine(variants, LabelFile), log);
        var files = Directory.EnumerateFiles(source, "*.glb").Select(f => (Path: f, Key: Path.GetFileNameWithoutExtension(f), Variant: false))
            .Concat(Directory.Exists(variants) ? Directory.EnumerateFiles(variants, "*.glb").Select(f => (Path: f, Key: Path.GetFileNameWithoutExtension(f), Variant: true)) : [])
            .Concat(SceneSource(source) is { } scene ? [(Path: scene, Key: BlenderRender.SceneKey, Variant: false)] : [])
            .OrderBy(f => f.Key, StringComparer.OrdinalIgnoreCase);
        foreach (var (glb, key, isVariant) in files)
        {
            if (key.Equals(ShowroomKey, StringComparison.OrdinalIgnoreCase)) continue;
            if (!CarModelPack.IsKey(key))
            {
                log.WriteLine($"Skipped {Path.GetFileName(glb)}: rename it to the car's iRacing folder name.");
                continue;
            }
            if (isVariant != (CarModelPack.Split(key).Variant is not null))
            {
                log.WriteLine(isVariant
                    ? $"Skipped {Path.GetFileName(glb)}: name variants <car folder>.<variant>.glb (stockcars fordmustang2022.superspeedway.glb)."
                    : $"Skipped {Path.GetFileName(glb)}: a name with a dot is a variant, so it goes in the {VariantFolder} folder.");
                continue;
            }
            string? label = isVariant ? null : labels.GetValueOrDefault(key);
            string file = CarModelPack.FileFor(key);
            string target = Path.Combine(output, file);
            var before = old.FirstOrDefault(e => e.Key.Equals(key, StringComparison.OrdinalIgnoreCase));
            string stampPath = Path.Combine(output, "stamps", Path.ChangeExtension(file, ".sha256"));
            Directory.CreateDirectory(Path.GetDirectoryName(stampPath)!);
            var model = new FileInfo(glb);
            string tagsPath = CarPartTags.PathFor(source, key);
            var tags = new FileInfo(tagsPath);
            string bakePath = CarModelBake.PathFor(source, key);
            var baked = new FileInfo(bakePath);
            var compressed = new FileInfo(CarModelTextures.PathFor(source, key));
            string sizeAndDate = $"{model.Length} {model.LastWriteTimeUtc.Ticks}" + (tags.Exists ? $" {tags.Length} {tags.LastWriteTimeUtc.Ticks}" : "")
                + (baked.Exists ? $" bake {baked.Length} {baked.LastWriteTimeUtc.Ticks}" : "")
                + (compressed.Exists ? $" textures {compressed.Length} {compressed.LastWriteTimeUtc.Ticks}" : "");
            string[] stamp = File.Exists(stampPath) ? File.ReadAllText(stampPath).Trim().Split(' ', 2) : [];
            bool packedBefore = before is not null && File.Exists(target);
            if (packedBefore && stamp.Length == 2 && stamp[1] == sizeAndDate)
            {
                entries.Add(before! with { Label = label });
                log.WriteLine($"{key}: unchanged");
                continue;
            }
            byte[] bytes = File.ReadAllBytes(glb);
            if (glb.EndsWith(".glb", StringComparison.OrdinalIgnoreCase))
            {
                string modelHash = CarModelPack.Hash(bytes);
                bytes = CarPartTags.WithTags(bytes, tagsPath, markStale: false, out string? note);
                if (note is not null) log.WriteLine($"{key}: {note}");
                bytes = CarModelBake.WithBake(bytes, modelHash, bakePath, out string? bakeNote);
                if (bakeNote is not null) log.WriteLine($"{key}: {bakeNote}");
                bytes = CarModelTextures.WithCompressed(bytes, modelHash, source, key, out string? textureNote);
                if (textureNote is not null) log.WriteLine($"{key}: {textureNote}");
            }
            string sourceHash = CarModelPack.Hash(bytes);
            if (packedBefore && stamp.Length > 0 && stamp[0] == sourceHash)
            {
                File.WriteAllText(stampPath, $"{sourceHash} {sizeAndDate}");
                entries.Add(before! with { Label = label });
                log.WriteLine($"{key}: unchanged");
                continue;
            }
            byte[] pack = CarModelPack.Seal(bytes, secret);
            File.WriteAllBytes(target, pack);
            File.WriteAllText(stampPath, $"{sourceHash} {sizeAndDate}");
            var entry = new CarModelEntry(key, file, pack.LongLength, CarModelPack.Hash(pack), (before?.Version ?? 0) + 1, label);
            entries.Add(entry);
            log.WriteLine($"{key}: {bytes.LongLength / 1048576.0:0.0} MB -> {pack.LongLength / 1048576.0:0.0} MB");
        }
        File.WriteAllText(listPath, CarModelManifest.Write(entries), new UTF8Encoding(false));
        log.WriteLine($"{entries.Count} car models in {CarModelManifest.FileName}.");
        return 0;
    }

    public const string VariantFolder = "variants", LabelFile = "names.txt", SceneFolder = "showroom-source";


    private static string? SceneSource(string models)
    {
        string folder = Path.Combine(models, SceneFolder);
        try { return Directory.Exists(folder) ? Directory.EnumerateFiles(folder, "*.blend").OrderBy(f => f, StringComparer.OrdinalIgnoreCase).FirstOrDefault() : null; }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { return null; }
    }

    internal static Dictionary<string, string> ParseLabels(IEnumerable<string> lines, TextWriter? log = null)
    {
        var map = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        foreach (var raw in lines)
        {
            string line = raw.Trim();
            if (line.Length == 0) continue;
            int eq = line.IndexOf('=');
            string car = eq > 0 ? line[..eq].Trim() : "", label = eq > 0 ? line[(eq + 1)..].Trim() : "";
            if (!CarModelPack.IsKey(car) || CarModelPack.Split(car).Variant is not null || label.Length is 0 or > CarModelManifest.LabelLength)
            {
                log?.WriteLine($"Skipped “{line}” in {LabelFile}: write it as <car folder>=<name>.");
                continue;
            }
            map[car] = label;
        }
        return map;
    }

    private static Dictionary<string, string> ReadLabels(string path, TextWriter log) =>
        File.Exists(path) ? ParseLabels(File.ReadAllLines(path), log) : new(StringComparer.OrdinalIgnoreCase);
}
