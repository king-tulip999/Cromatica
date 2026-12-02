using System.Globalization;
using System.IO;
using System.Windows;
using System.Windows.Media;

namespace Core.LiveryShop;

internal static class InstalledFonts
{
    public sealed record Face(int Weight, bool Italic, string Path);
    public sealed record Family(string Name, List<Face> Faces);

    private static readonly Lazy<IReadOnlyList<Family>> Scanned = new(Scan);

    public static IReadOnlyList<Family> All => Scanned.Value;

    public static (string Mime, byte[] Bytes)? Read(string family, int weight, bool italic)
    {
        var face = All.FirstOrDefault(f => f.Name.Equals(family, StringComparison.OrdinalIgnoreCase))?.Faces.FirstOrDefault(f => f.Weight == weight && f.Italic == italic);
        if (face is null) return null;
        string mime = Path.GetExtension(face.Path).Equals(".otf", StringComparison.OrdinalIgnoreCase) ? "font/otf" : "font/ttf";
        return (mime, File.ReadAllBytes(face.Path));
    }

    private static IEnumerable<string> Folders() =>
    [
        Environment.GetFolderPath(Environment.SpecialFolder.Fonts),
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Microsoft", "Windows", "Fonts"),
    ];

    private static IReadOnlyList<Family> Scan()
    {
        var families = new Dictionary<string, Family>(StringComparer.OrdinalIgnoreCase);
        foreach (string folder in Folders())
        {
            List<string> files;
            try { files = Directory.Exists(folder) ? Directory.EnumerateFiles(folder).ToList() : []; }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { continue; }
            foreach (string path in files)
            {
                string extension = Path.GetExtension(path);
                if (!extension.Equals(".ttf", StringComparison.OrdinalIgnoreCase) && !extension.Equals(".otf", StringComparison.OrdinalIgnoreCase)) continue;
                GlyphTypeface glyphs;
                try { glyphs = new GlyphTypeface(new Uri(path)); }
                catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or FileFormatException or NotSupportedException or ArgumentException or NullReferenceException or IndexOutOfRangeException) { continue; }
                if (!HasLatin(glyphs) || NameOf(glyphs.FamilyNames) is not { } name) continue;
                if (!families.TryGetValue(name, out var family)) families[name] = family = new Family(name, []);
                int weight = glyphs.Weight.ToOpenTypeWeight();
                bool italic = glyphs.Style != FontStyles.Normal;
                if (!family.Faces.Any(f => f.Weight == weight && f.Italic == italic)) family.Faces.Add(new Face(weight, italic, path));
            }
        }
        return families.Values.OrderBy(f => f.Name, StringComparer.OrdinalIgnoreCase).ToList();
    }

    private static bool HasLatin(GlyphTypeface glyphs)
    {
        try { return !glyphs.Symbol && "AZaz09".All(c => glyphs.CharacterToGlyphMap.ContainsKey(c)); }
        catch (Exception ex) when (ex is IOException or FileFormatException or NotSupportedException or NullReferenceException or IndexOutOfRangeException) { return false; }
    }

    private static string? NameOf(IDictionary<CultureInfo, string> names)
    {
        string? name = names.TryGetValue(CultureInfo.GetCultureInfo("en-US"), out var english) ? english : names.Values.FirstOrDefault();
        name = name?.Trim();
        return string.IsNullOrEmpty(name) || name.StartsWith('@') ? null : name;
    }
}
