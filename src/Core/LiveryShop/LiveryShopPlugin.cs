using Core.Plugins;
using Core.Services;
using Core.Views;

namespace Core.LiveryShop;

internal sealed class LiveryShopPlugin : Plugin
{
    public const string PluginId = "livery-shop";
    public const string PageKey = "livery";
    public const string Anchor = "livery.editor";

    public override string Id => PluginId;
    public override AppKind App => AppKind.Graphica;
    public override string Name => "Livery Shop";
    public override string Description => "Paint your iRacing car: shapes, numbers, logos and finishes, saved straight into iRacing.";
    public override string Icon => "I.Palette";
    public override (string Soft, string Deep) Colors => ("PlumSoft", "PlumDeep");
    public override int Order => 65;

    public override string Reads =>
        "While its page is open: the car folders in Documents\\iRacing\\paint, and your customer ID and last car from your newest telemetry files. When you open Load livery: the paint files in that car's folder, and driver and team names from that car's newest telemetry files. The car template files you choose to load. For the car preview: iRacing's own car picture service on this PC (only while the iRacing app is open).";
    public override string BackgroundWork =>
        "None while its page is closed. While it's open, the editor runs in a WebView2 window inside Graphica and saves your paint shortly after each change.";
    public override string Changes =>
        "Only your paint files: car_ID.tga and car_spec_ID.tga in the car's folder in Documents\\iRacing\\paint, written when the editor saves. In a session it asks iRacing to reload paints. Your designs are kept in Graphica's own folder (livery-shop).";

    public override IReadOnlyList<PluginPage> Pages { get; } = new[]
    {
        new PluginPage(PageKey, "Livery Shop", "I.Palette", (app, window) => new LiveryShopPage(app, window)),
    };

    public override IEnumerable<SearchEntry> SearchEntries { get; } = new SearchEntry[]
    {
        new("Livery Shop", "Design car paints with templates, team colors, numbers, logos and finishes. Saves into iRacing and previews your car.", "Livery Shop", PageKey, Anchor,
            "livery paint painter tga spec map finish template trading paints decal number sponsor logo car preview"),
    };

    protected override void OnStart(AppServices app) { }

    protected override void OnStop(AppServices app) { }
}
