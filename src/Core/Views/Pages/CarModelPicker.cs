using System.Windows;
using System.Windows.Controls;
using Core.LiveryShop;
using Core.Services;
using Core.SimRacing.Race;
using Core.SimRacing.Setups;

namespace Core.Views.Pages;

internal sealed class CarModelPicker : ContentControl
{
    private sealed record Car(string Dir, string Name, string Class, List<string> Keys);

    private const string All = "All", Local = "Local", Updates = "Updates";

    private readonly AppServices _app;
    private readonly StackPanel _views = new();
    private readonly StackPanel _classes = new();
    private readonly StackPanel _cars = new();
    private readonly ScrollViewer _carScroll;
    private readonly TextBlock _title = new(), _meta = new();
    private readonly TextBlock _summary = new() { TextWrapping = TextWrapping.Wrap, VerticalAlignment = VerticalAlignment.Center };
    private readonly TextBox _search = Ui.Search(new TextBox { Margin = new Thickness(0, 0, 0, 8) });
    private readonly Button _tickAll = new() { Style = Ui.Res<Style>("GhostButton") };
    private readonly Button _download, _delete, _stop;
    private readonly HashSet<string> _picked = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<string, TextBlock> _states = new(StringComparer.OrdinalIgnoreCase);
    private List<Car> _list = new();
    private string _view = All;
    private bool _busy;
    private bool _fillWanted, _waitingToFill;

    public CarModelPicker(AppServices app)
    {
        _app = app;
        _summary.Style = Ui.Res<Style>("Caption");
        _search.Tag = "Find a car";
        _search.TextChanged += (_, _) => FillCars();
        _tickAll.Click += (_, _) => TickShown();
        _download = Ui.LabeledButton("I.Download", "Download selected", () => _ = DownloadAsync(PickedKeys()), "PrimaryButton");
        _download.Margin = new Thickness(Ui.ButtonGap, 0, 0, 0);
        _delete = Ui.LabeledButton("I.Trash", "Delete selected", DeleteSelected);
        _delete.Margin = new Thickness(Ui.ButtonGap, 0, 0, 0);
        _stop = new Button { Content = "Stop downloads", Margin = new Thickness(Ui.ButtonGap, 0, 0, 0), Visibility = Visibility.Collapsed };
        _stop.Click += (_, _) => CarModels.StopAll();

        var bottom = new DockPanel { Margin = new Thickness(0, 12, 0, 0) };
        foreach (var button in new[] { _download, _delete, _stop })
        {
            DockPanel.SetDock(button, Dock.Right);
            bottom.Children.Add(button);
        }
        bottom.Children.Add(_summary);

        var classScroll = new ScrollViewer { Content = _classes, VerticalScrollBarVisibility = ScrollBarVisibility.Auto, Focusable = false };
        var left = new DockPanel { LastChildFill = true };
        var classHead = SidePick.Eyebrow("Classes", new Thickness(16, 0, 16, 8));
        var divider = SidePick.Divider();
        foreach (var top in new FrameworkElement[] { _views, divider, classHead })
        {
            DockPanel.SetDock(top, Dock.Top);
            left.Children.Add(top);
        }
        left.Children.Add(classScroll);

        _carScroll = new ScrollViewer { Content = _cars, VerticalScrollBarVisibility = ScrollBarVisibility.Auto, Focusable = false };
        var head = SidePick.Head(_title, _meta, _tickAll);
        var right = new DockPanel { LastChildFill = true };
        DockPanel.SetDock(head, Dock.Top);
        DockPanel.SetDock(_search, Dock.Top);
        right.Children.Add(head);
        right.Children.Add(_search);
        right.Children.Add(_carScroll);

        var body = new DockPanel { LastChildFill = true };
        DockPanel.SetDock(bottom, Dock.Bottom);
        body.Children.Add(bottom);
        body.Children.Add(SidePick.Panes(left, right));
        Content = body;

        Loaded += (_, _) =>
        {
            CarModels.Changed += OnChanged;
            CarModels.Progress += OnProgress;
            _ = CarModels.RefreshAsync(_app.Demo);
            _fillWanted = true;
            _waitingToFill = true;
            Motion.AfterPageSettles(Dispatcher, () =>
            {
                _waitingToFill = false;
                if (IsLoaded && _fillWanted) Fill();
            });
        };
        Unloaded += (_, _) =>
        {
            CarModels.Changed -= OnChanged;
            CarModels.Progress -= OnProgress;
        };
    }

    private const double OpenHeight = 520;

    protected override Size MeasureOverride(Size constraint)
    {
        var size = base.MeasureOverride(constraint);
        return double.IsInfinity(constraint.Height) ? new Size(size.Width, Math.Min(size.Height, OpenHeight)) : size;
    }

    private List<string> PickedKeys() => _list.Where(c => _picked.Contains(c.Dir)).SelectMany(c => c.Keys).Where(CarModels.Missing).ToList();

    private void OnChanged() => Dispatcher.BeginInvoke(new Action(() => { if (_waitingToFill) _fillWanted = true; else Fill(); }));

    private void OnProgress(string key, long done, long total)
    {
        if (_states.TryGetValue(CarModelPack.Split(key).Car, out var text) && total > 0) text.Text = $"Downloading {100 * done / total}%";
    }

    private static long MissingSize(Car car) => car.Keys.Where(CarModels.Missing).Sum(k => CarModels.Find(k)?.Size ?? 0);

    private static long Size(Car car) => car.Keys.Sum(k => CarModels.HasLocal(k) ? CarModels.SizeOnDisk(k) : CarModels.Find(k)?.Size ?? 0);

    private static bool IsShowroom(string key) =>
        key.Equals(CarModels.ShowroomKey, StringComparison.OrdinalIgnoreCase) || key.Equals(BlenderRender.SceneKey, StringComparison.OrdinalIgnoreCase);

    private static bool Downloading(Car car) => car.Keys.Any(k => CarModels.StateOf(k) == CarModelState.Downloading);

    private static bool Update(Car car) => !Downloading(car) && car.Keys.Any(k => CarModels.StateOf(k) == CarModelState.UpdateAvailable);

    private static bool OnPc(Car car) => car.Keys.Any(CarModels.IsDownloaded);

    private static bool CanPick(Car car) => CarModels.Supported && !Downloading(car);

    private static List<string> Order() => SetupCars.Classes.Append(SetupCars.LegacyGroup).ToList();

    private List<Car> Load()
    {
        var keys = CarModels.Catalog.Select(e => e.Key).Concat(CarModels.LocalKeys).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        var cars = keys.Where(k => !IsShowroom(k)).GroupBy(k => CarModelPack.Split(k).Car, StringComparer.OrdinalIgnoreCase)
            .Select(g =>
            {
                var (name, cls, _, _) = SetupCars.Describe(g.Key, null);
                return new Car(g.Key, name, SetupCars.IsLegacy(g.Key) ? SetupCars.LegacyGroup : cls, g.OrderBy(k => k.Length).ToList());
            });
        return cars.OrderBy(c => c.Name, StringComparer.OrdinalIgnoreCase).ToList();
    }

    private List<Car> InView(string view) => view switch
    {
        All => _list,
        Local => _list.Where(OnPc).ToList(),
        Updates => _list.Where(Update).ToList(),
        _ => _list.Where(c => c.Class == view).ToList(),
    };

    private void Fill()
    {
        _fillWanted = false;
        _list = Load();
        _picked.RemoveWhere(d => !_list.Any(c => c.Dir.Equals(d, StringComparison.OrdinalIgnoreCase) && CanPick(c)));
        bool known = _view is All or Local || (_view == Updates && _list.Any(Update)) || _list.Any(c => c.Class == _view);
        if (!known) _view = All;
        FillViews();
        FillCars();
    }

    private void FillViews()
    {
        _views.Children.Clear();
        _classes.Children.Clear();
        if (_list.Count == 0) return;
        _views.Children.Add(ViewRow(All, "All cars"));
        _views.Children.Add(ViewRow(Local, "On this PC"));
        if (_list.Any(Update)) _views.Children.Add(ViewRow(Updates, "Updates"));
        foreach (var cls in Order().Where(cls => _list.Any(c => c.Class == cls))) _classes.Children.Add(ViewRow(cls, cls));
    }

    private FrameworkElement ViewRow(string view, string name)
    {
        var cars = InView(view);
        return SidePick.NavRow(name, cars.Count, cars.Count(c => _picked.Contains(c.Dir)), view == _view, () =>
        {
            _view = view;
            _search.Clear();
            FillViews();
            FillCars();
            _carScroll.ScrollToTop();
        });
    }

    private List<Car> Shown()
    {
        string filter = _search.Text.Trim();
        return InView(_view).Where(c => filter.Length == 0 || c.Name.Contains(filter, StringComparison.OrdinalIgnoreCase) || c.Dir.Contains(filter, StringComparison.OrdinalIgnoreCase)
            || c.Class.Contains(filter, StringComparison.OrdinalIgnoreCase)).ToList();
    }

    private void FillCars()
    {
        double offset = _carScroll.VerticalOffset;
        _states.Clear();
        _cars.Children.Clear();
        var scope = InView(_view);
        _title.Text = _view switch { All => "All cars", Local => "On this PC", _ => _view };
        int local = scope.Count(OnPc);
        _meta.Text = _list.Count == 0 ? "" : RaceFormat.Count(scope.Count, "car") + ", " + StorageCleanup.Size(scope.Sum(Size))
            + (_view is not (Local or Updates) && local > 0 ? $", {local} on this PC" : "");
        bool ready = CarModels.Supported && _list.Count > 0;
        _search.Visibility = _tickAll.Visibility = ready ? Visibility.Visible : Visibility.Collapsed;
        if (!ready)
        {
            string text = !CarModels.Supported ? "This build can't open 3D car models."
                : CarModels.CatalogError ?? (CarModels.Checked ? "No 3D car models are published yet." : "Loading the list…");
            _cars.Children.Add(Ui.EmptyState("I.Download", "No cars to show", text));
            Buttons();
            return;
        }
        var shown = Shown();
        if (shown.Count == 0)
            _cars.Children.Add(_search.Text.Trim().Length > 0 ? Ui.EmptyState("I.Search", "No cars found", "Try another name or class.")
                : Ui.EmptyState("I.Download", "No models on this PC yet", "Tick cars in a class and download them."));
        if (_view is All or Local or Updates)
        {
            foreach (var cls in Order())
            {
                var cars = shown.Where(c => c.Class == cls).ToList();
                if (cars.Count == 0) continue;
                int here = cars.Count(OnPc);
                _cars.Children.Add(SidePick.GroupHead(cls, _view == All && here > 0 ? $"{here} of {cars.Count} on this PC" : null));
                foreach (var car in cars) _cars.Children.Add(Row(car));
            }
        }
        else
            foreach (var car in shown) _cars.Children.Add(Row(car));
        _carScroll.ScrollToVerticalOffset(offset);
        Buttons();
    }

    private FrameworkElement Row(Car car)
    {
        FrameworkElement state;
        if (Downloading(car))
        {
            var text = SidePick.Text(car.Keys.Select(CarModels.ProgressOf).FirstOrDefault(p => p is { Total: > 0 }) is { } p ? $"Downloading {100 * p.Done / p.Total}%" : "Downloading", 12, "Text");
            _states[car.Dir] = text;
            state = text;
        }
        else if (Update(car)) state = SidePick.Text("Update ready, " + StorageCleanup.Size(MissingSize(car)), 12, "AccentText");
        else if (OnPc(car)) state = Ui.Chip("On this PC");
        else
        {
            var size = SidePick.Text(StorageCleanup.Size(Size(car)), 12, "TextFaint");
            size.MinWidth = 52;
            size.TextAlignment = TextAlignment.Right;
            state = size;
        }
        return SidePick.TickRow(car.Name, () => _picked.Contains(car.Dir), CanPick(car), state, () =>
        {
            if (!_picked.Remove(car.Dir)) _picked.Add(car.Dir);
            FillViews();
            Buttons();
        });
    }

    private void TickShown()
    {
        var open = Shown().Where(CanPick).ToList();
        bool all = open.Count > 0 && open.All(c => _picked.Contains(c.Dir));
        foreach (var car in open)
            if (all) _picked.Remove(car.Dir); else _picked.Add(car.Dir);
        FillViews();
        foreach (var row in _cars.Children.OfType<Border>()) (row.Tag as Action)?.Invoke();
        Buttons();
    }

    private void Buttons()
    {
        var open = Shown().Where(CanPick).ToList();
        string label = open.Count > 0 && open.All(c => _picked.Contains(c.Dir)) ? "Untick all" : "Tick all";
        _tickAll.Content = label;
        _tickAll.IsEnabled = open.Count > 0;

        bool can = !_app.Demo && !_busy && CarModels.Batch is null && CarModels.Supported;
        var picked = _list.Where(c => _picked.Contains(c.Dir)).ToList();
        var get = picked.Where(c => c.Keys.Any(CarModels.Missing)).ToList();
        _download.Content = Ui.IconLabel("I.Download", get.Count > 0 ? $"Download {RaceFormat.Count(get.Count, "model")} ({StorageCleanup.Size(get.Sum(MissingSize))})" : "Download selected");
        _download.IsEnabled = can && get.Count > 0;
        int delete = picked.Count(OnPc);
        _delete.Content = Ui.IconLabel("I.Trash", delete > 0 ? $"Delete {delete} from this PC" : "Delete selected");
        _delete.IsEnabled = can && delete > 0;
        _download.Visibility = _delete.Visibility = CarModels.Supported && _list.Count > 0 ? Visibility.Visible : Visibility.Collapsed;
        _stop.Visibility = CarModels.Batch is not null || CarModels.AnyDownloading ? Visibility.Visible : Visibility.Collapsed;

        long used = CarModels.LocalKeys.Where(CarModels.IsDownloaded).Sum(CarModels.SizeOnDisk);
        int local = _list.Count(OnPc);
        _summary.Text = !CarModels.Supported || _list.Count == 0 ? ""
            : CarModels.Batch is { } batch ? $"Downloading, {RaceFormat.Count(batch.Total - batch.Current + 1, "model")} to go."
            : $"{RaceFormat.Count(local, "model")} on this PC, {StorageCleanup.Size(used)}. A car's model also downloads when you open it in 3D."
              + (CarModels.CatalogError is { } failure ? " " + failure : "")
              + (_app.Demo ? " Downloads are off in demo mode." : "");
    }

    private async Task DownloadAsync(List<string> keys)
    {
        if (_busy || _app.Demo || keys.Count == 0) return;
        _busy = true;
        _picked.Clear();
        Buttons();
        (int Done, string? FailedKey, string? Error) result;
        try { result = await CarModels.DownloadManyAsync(keys, _app.Demo); }
        finally
        {
            _busy = false;
            Fill();
        }
        if (result.FailedKey is { } key) _app.Notify("Download stopped", $"{_list.FirstOrDefault(c => c.Keys.Contains(key))?.Name ?? key}: {result.Error}", NoticeKind.Warning, important: true);
        else if (result.Done > 0) _app.Notify("3D car models downloaded", RaceFormat.Count(result.Done, "model") + " ready.", NoticeKind.Success);
    }

    private void DeleteSelected()
    {
        if (_app.Demo) return;
        try
        {
            foreach (var key in _list.Where(c => _picked.Contains(c.Dir)).SelectMany(c => c.Keys).Where(CarModels.IsDownloaded).ToList()) CarModels.Delete(key);
        }
        catch (Exception ex) when (ex is System.IO.IOException or UnauthorizedAccessException)
        {
            _app.Notify("Couldn't delete", ex.Message, NoticeKind.Warning);
        }
        _picked.Clear();
        Fill();
    }
}
