using System.Globalization;
using System.IO;
using System.Text.Json;
using Core.Config;
using Core.Services;
using Core.SimRacing.Race;
using Microsoft.Web.WebView2.Core;

namespace Core.LiveryShop;

internal static class ViewStats
{
    private const int MaxLength = 8192;
    private static string? _latest;

    private static string FilePath => Path.Combine(ConfigStore.Folder, OldData.LiveryFolder, "view-stats.json");

    public static void Save(JsonElement message, bool demo)
    {
        string text = message.GetRawText();
        if (text.Length > MaxLength) return;
        _latest = text;
        if (demo) return;
        Task.Run(() =>
        {
            try
            {
                Directory.CreateDirectory(Path.GetDirectoryName(FilePath)!);
                File.WriteAllText(FilePath, text);
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { }
        });
    }

    private static string? Load()
    {
        if (_latest is not null) return _latest;
        try
        {
            return File.Exists(FilePath) ? File.ReadAllText(FilePath) : null;
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            return null;
        }
    }

    private static string WebViewVersion()
    {
        try
        {
            return CoreWebView2Environment.GetAvailableBrowserVersionString() ?? "not installed";
        }
        catch (WebView2RuntimeNotFoundException)
        {
            return "not installed";
        }
    }

    public static IEnumerable<string> ReportLines()
    {
        yield return $"- WebView2 {WebViewVersion()}";
        string? json = Load();
        JsonElement root = default;
        bool read = false;
        if (json is not null)
        {
            try
            {
                using var doc = JsonDocument.Parse(json);
                root = doc.RootElement.Clone();
                read = root.ValueKind == JsonValueKind.Object;
            }
            catch (JsonException) { }
        }
        if (!read)
        {
            yield return "- The 3D view hasn't been opened yet.";
            yield break;
        }
        foreach (string line in Lines(root)) yield return line;
    }

    internal static IEnumerable<string> Lines(JsonElement root)
    {
        string gpu = Text(root, "gpu");
        if (gpu.Length > 0)
        {
            string vendor = Text(root, "vendor");
            int samples = Int(root, "maxSamples");
            yield return $"- Graphics: {gpu}{(vendor.Length > 0 ? $" ({vendor})" : "")}, WebGL {Int(root, "webgl")}, largest texture {Int(root, "maxTexture")} px{(samples > 0 ? $", up to {samples}x multisampling" : "")}";
        }
        string screen = Text(root, "screen"), view = Text(root, "view");
        if (screen.Length > 0)
            yield return $"- Screen {screen} px at {Num(Double(root, "ratio") * 100, 0)}% scaling, 3D view {view} px";
        yield return $"- Faster 3D: {(Bool(root, "fast") ? "on" : "off")}";
        string car = Text(root, "car");
        if (car.Length > 0)
            yield return $"- Last car opened: {car}, ready in {Num(Int(root, "loadMs") / 1000.0, 1)} {Units.S}{(Bool(root, "firstLoad") ? " (first load on this PC)" : "")}";
        yield return Frames("Full quality", root, "full");
        yield return Frames("Faster 3D", root, "faster");
        if (root.TryGetProperty("test", out var test) && test.ValueKind == JsonValueKind.Object)
            yield return $"- PC test: full quality {Test(test, "full")}, Faster 3D {Test(test, "faster")}";
    }

    private static string Frames(string label, JsonElement root, string name)
    {
        if (!root.TryGetProperty(name, out var f) || f.ValueKind != JsonValueKind.Object)
            return $"- {label}: not measured yet";
        double ms = Double(f, "frameMs");
        return $"- {label}: {Num(ms, 1)} {Units.Ms} a frame ({Fps(ms)} fps), slowest 5% {Num(Double(f, "slowMs"), 1)} {Units.Ms}, {Int(f, "frames")} frames while moving";
    }

    private static string Test(JsonElement test, string name)
    {
        if (!test.TryGetProperty(name, out var t) || t.ValueKind != JsonValueKind.Object) return RaceFormat.Missing;
        double ms = Double(t, "frameMs"), draw = Double(t, "drawMs");
        return $"{Fps(ms)} fps ({Num(ms, 1)} {Units.Ms} a frame, drawing takes {Num(draw, 1)} {Units.Ms})";
    }

    private static string Fps(double ms) => ms > 0 ? Num(1000 / ms, 0) : RaceFormat.Missing;

    private static string Num(double value, int digits) => Math.Round(value, digits).ToString(digits == 0 ? "0" : "0.0", CultureInfo.InvariantCulture);

    private static string Text(JsonElement e, string name)
    {
        if (!e.TryGetProperty(name, out var v) || v.ValueKind != JsonValueKind.String) return "";
        string s = v.GetString() ?? "";
        return s.Length > 160 ? s[..160] : s;
    }

    private static double Double(JsonElement e, string name) =>
        e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.Number && v.TryGetDouble(out double d) && double.IsFinite(d) ? d : 0;

    private static int Int(JsonElement e, string name) => (int)Math.Clamp(Double(e, name), 0, int.MaxValue);

    private static bool Bool(JsonElement e, string name) => e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.True;
}
