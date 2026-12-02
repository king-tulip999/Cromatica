using Core.SimRacing;

namespace Core.LiveryShop;

internal static class CarClasses
{
    public const string Other = "Other";

    public static readonly string[] Order =
    [
        "GT3", "GT4", "GTE", "Prototypes", "Touring and cups", "Open wheel", "Stock cars", "Trucks", "Supercars",
        "Asphalt short track", "Dirt oval", "Rallycross", "Off-road", "Classics", Other,
    ];

    private static readonly Dictionary<string, string> Named = new(StringComparer.OrdinalIgnoreCase)
    {
        ["mclarenmp4"] = "GT3",
        ["fordgt2017"] = "GTE", ["porsche991rsr"] = "GTE",
        ["audir18"] = "Prototypes", ["porsche919"] = "Prototypes", ["hpdarx01c"] = "Prototypes", ["rileydp"] = "Prototypes",
        ["c7vettedp"] = "Prototypes", ["ligierjsp320"] = "Prototypes", ["radical sr8"] = "Prototypes", ["radicalsr10"] = "Prototypes",
        ["dallarap217"] = "Prototypes", ["ferrari499p"] = "Prototypes", ["bmwlmdh"] = "Prototypes",
        ["kiaoptima"] = "Touring and cups",
        ["mclarenmp430"] = "Open wheel", ["williamsfw31"] = "Open wheel", ["mercedesw12"] = "Open wheel", ["mercedesw13"] = "Open wheel",
        ["raygr22"] = "Open wheel", ["rt2000"] = "Open wheel", ["indypropm18"] = "Open wheel", ["usf2000usf17"] = "Open wheel",
        ["euronascar"] = "Stock cars",
        ["fordv8sc"] = "Supercars",
        ["silvercrown"] = "Asphalt short track", ["sprint"] = "Asphalt short track", ["srx"] = "Asphalt short track",
        ["ministock"] = "Asphalt short track", ["latemodel"] = "Asphalt short track", ["latemodel2023"] = "Asphalt short track",
        ["superlatemodel"] = "Asphalt short track",
        ["subaruwrxsti"] = "Rallycross", ["fordfiestarswrc"] = "Rallycross",
        ["fordgt"] = "Classics", ["nissangtpzxt"] = "Classics", ["audi90gto"] = "Classics", ["astonmartin dbr9"] = "Classics",
        ["c6r"] = "Classics", ["lotus49"] = "Classics", ["lotus79"] = "Classics",
        ["crosscartn11"] = Other,
    };

    private static readonly (string Prefix, string Class)[] Prefixes =
    [
        ("dirt", "Dirt oval"), ("legends dirt", "Dirt oval"), ("legends", "Asphalt short track"),
        ("skmodified", "Asphalt short track"), ("streetstock", "Asphalt short track"),
        ("stockcars", "Stock cars"), ("trucks", "Trucks"), ("supercars", "Supercars"), ("v8supercars", "Supercars"),
        ("protrucks", "Off-road"), ("vwbeetlegrc", "Rallycross"),
        ("dallara", "Open wheel"), ("formula", "Open wheel"), ("superformula", "Open wheel"),
    ];

    private static readonly (string Part, string Class)[] Parts = [("gt3", "GT3"), ("gt4", "GT4"), ("gte", "GTE"), ("gtp", "Prototypes")];

    public static string Of(string dir)
    {
        if (Named.TryGetValue(dir, out var named)) return named;
        foreach (var (prefix, name) in Prefixes)
            if (dir.StartsWith(prefix, StringComparison.OrdinalIgnoreCase)) return name;
        foreach (var (part, name) in Parts)
            if (dir.Contains(part, StringComparison.OrdinalIgnoreCase)) return name;
        return CarArt.KeyOfDir(dir) is null ? Other : "Touring and cups";
    }
}
