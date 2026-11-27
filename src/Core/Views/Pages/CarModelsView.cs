using System.IO;
using System.Net.Http;
using System.Windows;
using System.Windows.Controls;
using Core.LiveryShop;
using Core.Services;

namespace Core.Views.Pages;

internal sealed class CarModelsView : ContentControl
{
    private readonly AppServices _app;
    private readonly StackPanel _body = new();
    private readonly StackPanel _rows = new();
    private readonly TextBlock _summary = new() { TextWrapping = TextWrapping.Wrap };
    private readonly TextBox _search = Ui.Search(new TextBox { Width = 220, HorizontalAlignment = HorizontalAlignment.Left });
    private readonly Button _getSelected, _deleteSelected, _getAll;
    private readonly HashSet<string> _picked = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<string, TextBlock> _states = new(StringComparer.OrdinalIgnoreCase);
    private Dictionary<string, string>? _names;
    private bool _busy;

    public CarModelsView(AppServices app)
    {
        _app = app;
        _summary.Style = Ui.Res<Style>("Caption");
        _search.Tag = "Find a car";
        _search.TextChanged += (_, _) => Fill();
        _getSelected = Ui.LabeledButton("I.Download", "Download selected", () => _ = DownloadAsync(_picked.ToList()), "PrimaryButton");
        _deleteSelected = Ui.LabeledButton("I.Trash", "Delete selected", DeleteSelected);
        _getAll = Ui.LabeledButton("I.Download", "Download all", () => _ = DownloadAsync(CarModels.Catalog.Select(e => e.Key).ToList()));
        _getSelected.Margin = _deleteSelected.Margin = Ui.AfterButton;
        var actions = new WrapPanel { Margin = new Thickness(0, 8, 0, 0), Children = { _getSelected, _deleteSelected, _getAll } };
        var list = new ScrollViewer { Content = _rows, MaxHeight = 360, VerticalScrollBarVisibility = ScrollBarVisibility.Auto, Margin = new Thickness(0, 8, 0, 0), Focusable = false };
        _body.Children.Add(_summary);
        _body.Children.Add(new Border { Margin = new Thickness(0, 8, 0, 0), Child = _search });
        _body.Children.Add(list);
        _body.Children.Add(actions);
        Content = _body;
        Loaded += (_, _) =>
        {
            CarModels.Changed += OnChanged;
            CarModels.Progress += OnProgress;
            _ = CarModels.RefreshAsync(_app.Demo);
            Fill();
        };
        Unloaded += (_, _) =>
        {
            CarModels.Changed -= OnChanged;
            CarModels.Progress -= OnProgress;
        };
    }

    private void OnChanged() => Dispatcher.BeginInvoke(new Action(Fill));

    private void OnProgress(string key, long done, long total)
    {
        if (_states.TryGetValue(key, out var text) && total > 0) text.Text = $"Downloading {100 * done / total}%";
    }

    private string NameOf(string key)
    {
        if (key.Equals(CarModels.ShowroomKey, StringComparison.OrdinalIgnoreCase)) return "Showroom (3D view set)";
        if (key.Equals(BlenderRender.SceneKey, StringComparison.OrdinalIgnoreCase)) return "Showroom (Blender renders)";
        if (CarModelPack.Split(key) is (var car, { } variant)) return $"{NameOf(car)} · {CarModelPack.VariantName(variant)}";
        _names ??= IracingPaint.Cars().GroupBy(c => c.Dir, StringComparer.OrdinalIgnoreCase).ToDictionary(g => g.Key, g => g.First().Name, StringComparer.OrdinalIgnoreCase);
        return _names.TryGetValue(key, out var name) ? name : key;
    }

    private static long SizeOf(string key) => CarModels.HasLocal(key) ? CarModels.SizeOnDisk(key) : CarModels.Find(key)?.Size ?? 0;

    private static string StateText(string key) => CarModels.StateOf(key) switch
    {
        CarModelState.Downloaded => "Downloaded",
        CarModelState.UpdateAvailable => "Update available",
        CarModelState.Downloading => CarModels.ProgressOf(key) is { Total: > 0 } p ? $"Downloading {100 * p.Done / p.Total}%" : "Downloading",
        _ => "",
    };

    private void Fill()
    {
        _rows.Children.Clear();
        _states.Clear();
        var keys = CarModels.Catalog.Select(e => e.Key).Concat(CarModels.LocalKeys).Distinct(StringComparer.OrdinalIgnoreCase)
            .Select(k => (Key: k, Name: NameOf(k))).OrderBy(c => c.Name, StringComparer.OrdinalIgnoreCase).ToList();
        _picked.RemoveWhere(k => !keys.Any(c => c.Key.Equals(k, StringComparison.OrdinalIgnoreCase)));
        long used = CarModels.LocalKeys.Sum(CarModels.SizeOnDisk);
        int local = CarModels.LocalKeys.Count();
        _summary.Text = !CarModels.Supported ? "This build can't open 3D car models."
            : keys.Count == 0 ? CarModels.CatalogError ?? (CarModels.Checked ? "No 3D car models are published yet." : "Loading the list…")
            : $"{RaceFormatCount(local, "model")} downloaded, {StorageCleanup.Size(used)} on this PC. A model also downloads when you open its car in 3D."
              + (CarModels.CatalogError is { } error ? " " + error : "")
              + (_app.Demo ? " Downloads are off in demo mode." : "");
        string filter = _search.Text.Trim();
        foreach (var (key, name) in keys)
        {
            if (filter.Length > 0 && !name.Contains(filter, StringComparison.OrdinalIgnoreCase) && !key.Contains(filter, StringComparison.OrdinalIgnoreCase)) continue;
            var row = new Grid { Margin = new Thickness(0, 1, 0, 1) };
            row.ColumnDefinitions.Add(new ColumnDefinition());
            row.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });
            row.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(72) });
            var tick = Ui.Switch(_picked.Contains(key), on => { if (on) _picked.Add(key); else _picked.Remove(key); Buttons(); });
            tick.Content = TextFit.TipWhenTrimmed(new TextBlock { Text = name, TextTrimming = TextTrimming.CharacterEllipsis });
            var state = new TextBlock { Text = StateText(key), Style = Ui.Res<Style>("Caption"), VerticalAlignment = VerticalAlignment.Center, Margin = new Thickness(10, 0, 10, 0) };
            var size = new TextBlock { Text = StorageCleanup.Size(SizeOf(key)), Style = Ui.Res<Style>("Caption"), VerticalAlignment = VerticalAlignment.Center, TextAlignment = TextAlignment.Right };
            Grid.SetColumn(state, 1);
            Grid.SetColumn(size, 2);
            row.Children.Add(tick);
            row.Children.Add(state);
            row.Children.Add(size);
            _states[key] = state;
            _rows.Children.Add(row);
        }
        _search.Visibility = keys.Count > 8 ? Visibility.Visible : Visibility.Collapsed;
        _getAll.Parent.SetValue(VisibilityProperty, CarModels.Supported ? Visibility.Visible : Visibility.Collapsed);
        Buttons();
    }

    private static string RaceFormatCount(int n, string word) => Core.SimRacing.Race.RaceFormat.Count(n, word);

    private void Buttons()
    {
        bool can = !_app.Demo && !_busy && CarModels.Supported;
        var toGet = _picked.Where(k => CarModels.Find(k) is not null && CarModels.StateOf(k) is CarModelState.NotDownloaded or CarModelState.UpdateAvailable).ToList();
        long getSize = toGet.Sum(k => CarModels.Find(k)!.Size);
        SetLabel(_getSelected, toGet.Count > 0 ? $"Download selected ({StorageCleanup.Size(getSize)})" : "Download selected");
        _getSelected.IsEnabled = can && toGet.Count > 0;
        _deleteSelected.IsEnabled = can && _picked.Any(CarModels.HasLocal);
        var missing = CarModels.Catalog.Where(e => CarModels.StateOf(e.Key) is CarModelState.NotDownloaded or CarModelState.UpdateAvailable).ToList();
        SetLabel(_getAll, missing.Count > 0 ? $"Download all ({StorageCleanup.Size(missing.Sum(e => e.Size))})" : "Download all");
        _getAll.IsEnabled = can && missing.Count > 0;
    }

    private static void SetLabel(Button button, string text) => button.Content = Ui.IconLabel("I.Download", text);

    private async Task DownloadAsync(List<string> keys)
    {
        if (_busy || _app.Demo) return;
        _busy = true;
        Buttons();
        int done = 0;
        string? failed = null;
        try
        {
            foreach (var key in keys)
            {
                if (CarModels.Find(key) is null || CarModels.StateOf(key) is not (CarModelState.NotDownloaded or CarModelState.UpdateAvailable)) continue;
                try
                {
                    await CarModels.DownloadAsync(key, _app.Demo);
                    done++;
                }
                catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or IOException or UnauthorizedAccessException or InvalidOperationException)
                {
                    failed = $"{NameOf(key)}: {ex.Message}";
                    break;
                }
            }
        }
        finally
        {
            _busy = false;
            _picked.Clear();
            Fill();
        }
        if (failed is not null) _app.Notify("Download stopped", failed, NoticeKind.Warning, important: true);
        else if (done > 0) _app.Notify("3D car models downloaded", RaceFormatCount(done, "model") + " ready.", NoticeKind.Success);
    }

    private void DeleteSelected()
    {
        if (_app.Demo) return;
        var keys = _picked.Where(CarModels.HasLocal).ToList();
        try
        {
            foreach (var key in keys) CarModels.Delete(key);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            _app.Notify("Couldn't delete", ex.Message, NoticeKind.Warning);
        }
        _picked.Clear();
        Fill();
    }
}
