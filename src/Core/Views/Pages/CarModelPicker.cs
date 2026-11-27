using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using Core.Theme;
using Core.LiveryShop;
using Core.Services;
using Core.SimRacing.Race;
using Core.SimRacing.Setups;

namespace Core.Views.Pages;

internal sealed class CarModelPicker : ContentControl
{
    private sealed record Car(string Dir, string Name, string Class, List<string> Keys);

    private const double SearchWidth = 220, PanelGap = 8, MinColumnWidth = 270;
    private const string Showroom = "Showroom";

    private readonly AppServices _app;
    private readonly WrapPanel _classes = new() { Margin = new Thickness(0, 0, 0, 8) };
    private int _columns = 1;
    private readonly Grid _cars = new();
    private readonly Dictionary<string, FrameworkElement> _groups = new();
    private readonly ScrollViewer _carScroll;
    private readonly TextBlock _summary = new() { TextWrapping = TextWrapping.Wrap, VerticalAlignment = VerticalAlignment.Center };
    private readonly TextBox _search = Ui.Search(new TextBox { Width = SearchWidth, HorizontalAlignment = HorizontalAlignment.Left });
    private readonly Button _getSelected, _getAll, _deleteSelected;
    private readonly bool _setup;
    private readonly HashSet<string> _picked = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<string, TextBlock> _states = new(StringComparer.OrdinalIgnoreCase);
    private List<Car> _list = new();
    private bool _busy;

    public CarModelPicker(AppServices app, bool setup)
    {
        _app = app;
        _setup = setup;
        _summary.Style = Ui.Res<Style>("Caption");
        _search.Tag = "Find a car";
        _search.TextChanged += (_, _) => Fill();
        _getSelected = Ui.LabeledButton("I.Download", "Download selected", () => _ = DownloadAsync(PickedKeys()));
        _getAll = Ui.LabeledButton("I.Download", "Download all", () => _ = DownloadAsync(_list.SelectMany(c => c.Keys).ToList()));
        _getSelected.Margin = new Thickness(12, 0, 0, 0);
        _getAll.Margin = new Thickness(Ui.ButtonGap, 0, 0, 0);
        _deleteSelected = Ui.LabeledButton("I.Trash", "Delete selected", DeleteSelected);
        _deleteSelected.Margin = new Thickness(Ui.ButtonGap, 0, 0, 0);

        var top = new DockPanel { Margin = new Thickness(0, 0, 0, 10) };
        foreach (var button in new[] { _getAll, _deleteSelected, _getSelected })
        {
            DockPanel.SetDock(button, Dock.Right);
            top.Children.Add(button);
        }
        top.Children.Add(_search);

        _carScroll = new ScrollViewer { Content = _cars, VerticalScrollBarVisibility = ScrollBarVisibility.Auto, Focusable = false };
        var body = new DockPanel { LastChildFill = true };
        DockPanel.SetDock(top, Dock.Top);
        DockPanel.SetDock(_classes, Dock.Top);
        DockPanel.SetDock(_summary, Dock.Bottom);
        body.Children.Add(top);
        body.Children.Add(_classes);
        body.Children.Add(_summary);
        body.Children.Add(_carScroll);
        Content = body;
        _carScroll.SizeChanged += (_, e) =>
        {
            if (e.WidthChanged && ColumnsFor(e.NewSize.Width) != _columns) Fill();
        };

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

    private const double OpenHeight = 520;

    protected override Size MeasureOverride(Size constraint)
    {
        var size = base.MeasureOverride(constraint);
        return double.IsInfinity(constraint.Height) ? new Size(size.Width, Math.Min(size.Height, OpenHeight)) : size;
    }

    public void DownloadPicked()
    {
        var keys = PickedKeys();
        if (keys.Count > 0) _ = DownloadAsync(keys);
    }

    private List<string> PickedKeys() => _list.Where(c => _picked.Contains(c.Dir)).SelectMany(c => c.Keys).ToList();

    private void OnChanged() => Dispatcher.BeginInvoke(new Action(Fill));

    private void OnProgress(string key, long done, long total)
    {
        if (_states.TryGetValue(CarModelPack.Split(key).Car, out var text) && total > 0) text.Text = $"Downloading {100 * done / total}%";
    }

    private static long MissingSize(Car car) => car.Keys.Where(CarModels.Missing).Sum(k => CarModels.Find(k)!.Size);

    private static long Size(Car car) => car.Keys.Sum(k => CarModels.HasLocal(k) ? CarModels.SizeOnDisk(k) : CarModels.Find(k)?.Size ?? 0);

    private static int ColumnsFor(double width) => Math.Clamp((int)((width + PanelGap) / (MinColumnWidth + PanelGap)), 1, 4);

    private static bool IsShowroom(string key) =>
        key.Equals(CarModels.ShowroomKey, StringComparison.OrdinalIgnoreCase) || key.Equals(BlenderRender.SceneKey, StringComparison.OrdinalIgnoreCase);

    private List<Car> Load()
    {
        var keys = CarModels.Catalog.Select(e => e.Key).Concat(CarModels.LocalKeys).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        var cars = keys.Where(k => !IsShowroom(k)).GroupBy(k => CarModelPack.Split(k).Car, StringComparer.OrdinalIgnoreCase)
            .Select(g =>
            {
                var (name, cls, _, _) = SetupCars.Describe(g.Key, null);
                return new Car(g.Key, name, cls, g.OrderBy(k => k.Length).ToList());
            });
        if (!_setup)
            cars = cars.Concat(keys.Where(IsShowroom).Select(k => new Car(k,
                k.Equals(CarModels.ShowroomKey, StringComparison.OrdinalIgnoreCase) ? "Showroom (3D view set)" : "Showroom (Blender renders)", Showroom, [k])));
        return cars.OrderBy(c => c.Name, StringComparer.OrdinalIgnoreCase).ToList();
    }

    private void Fill()
    {
        _list = Load();
        _picked.RemoveWhere(d => !_list.Any(c => c.Dir.Equals(d, StringComparison.OrdinalIgnoreCase) && (!_setup || c.Keys.Any(CarModels.Missing))));
        string filter = _search.Text.Trim();
        var shown = _list.Where(c => filter.Length == 0 || c.Name.Contains(filter, StringComparison.OrdinalIgnoreCase) || c.Dir.Contains(filter, StringComparison.OrdinalIgnoreCase)).ToList();
        var classes = SetupCars.Classes.Append(Showroom).Where(cls => shown.Any(c => c.Class == cls)).ToList();

        long used = CarModels.LocalKeys.Sum(CarModels.SizeOnDisk);
        int local = CarModels.LocalKeys.Count();
        _summary.Text = !CarModels.Supported ? "This build can't open 3D car models."
            : _list.Count == 0 ? CarModels.CatalogError ?? (CarModels.Checked ? "No 3D car models are published yet." : "Loading the list…")
            : _setup
                ? (local > 0 ? $"{local} on this PC ({StorageCleanup.Size(used)}). " : "") + "Ticked cars download after you press Get started."
                  + (CarModels.CatalogError is { } error ? " " + error : "")
                  + (_app.Demo ? " Downloading is off in demo mode." : "")
                : $"{RaceFormat.Count(local, "model")} downloaded, {StorageCleanup.Size(used)} on this PC. A model also downloads when you open its car in 3D."
                  + (CarModels.CatalogError is { } failure ? " " + failure : "")
                  + (_app.Demo ? " Downloads are off in demo mode." : "");
        DockPanel.SetDock(_summary, _list.Count == 0 ? Dock.Top : Dock.Bottom);
        _summary.Margin = new Thickness(0, _list.Count == 0 ? 0 : 10, 0, 0);

        _classes.Children.Clear();
        foreach (var cls in classes)
        {
            var inClass = shown.Where(c => c.Class == cls).ToList();
            int picked = inClass.Count(c => _picked.Contains(c.Dir));
            _classes.Children.Add(ClassButton(cls, picked > 0 ? $"{picked}/{inClass.Count}" : inClass.Count.ToString(), picked > 0));
        }

        double offset = _carScroll.VerticalOffset;
        _states.Clear();
        _groups.Clear();
        _cars.Children.Clear();
        _cars.ColumnDefinitions.Clear();
        if (_carScroll.ActualWidth > 0) _columns = ColumnsFor(_carScroll.ActualWidth);
        for (int i = 0; i < _columns; i++) _cars.ColumnDefinitions.Add(new ColumnDefinition());
        var columns = new StackPanel[_columns];
        var rows = new int[_columns];
        for (int i = 0; i < _columns; i++)
        {
            columns[i] = new StackPanel { Margin = new Thickness(0, 0, i < _columns - 1 ? PanelGap : 0, 0) };
            Grid.SetColumn(columns[i], i);
            _cars.Children.Add(columns[i]);
        }
        foreach (var cls in classes)
        {
            var cars = shown.Where(c => c.Class == cls).ToList();
            int column = Array.IndexOf(rows, rows.Min());
            var list = new StackPanel { Children = { Ui.SubHeader(cls, first: true) } };
            foreach (var car in cars) list.Children.Add(Cell(car));
            var panel = new Border
            {
                Child = list, BorderThickness = Hairline.Edges(), Padding = new Thickness(10, 8, 10, 8), Margin = new Thickness(0, 0, 0, PanelGap),
                Background = Ui.Res<Brush>("SurfaceAlt"), BorderBrush = Ui.Res<Brush>("Line"),
            };
            _groups[cls] = panel;
            columns[column].Children.Add(panel);
            rows[column] += cars.Count + 3;
        }
        _carScroll.ScrollToVerticalOffset(offset);
        Buttons();
    }

    private Button ClassButton(string cls, string count, bool hasPicks)
    {
        var number = new TextBlock { Text = count, Margin = new Thickness(7, 0, 0, 0), Opacity = hasPicks ? 1 : 0.6, VerticalAlignment = VerticalAlignment.Center };
        if (hasPicks) number.SetResourceReference(TextBlock.ForegroundProperty, "AccentText");
        var button = new Button
        {
            Content = new StackPanel { Orientation = Orientation.Horizontal, Children = { new TextBlock { Text = cls, VerticalAlignment = VerticalAlignment.Center }, number } },
            Margin = new Thickness(0, 0, Ui.ButtonGap, Ui.ButtonGap),
        };
        System.Windows.Automation.AutomationProperties.SetName(button, cls);
        button.Click += (_, _) =>
        {
            if (_groups.TryGetValue(cls, out var head))
                _carScroll.ScrollToVerticalOffset(_carScroll.VerticalOffset + head.TranslatePoint(new Point(), _carScroll).Y);
        };
        return button;
    }

    private FrameworkElement Cell(Car car)
    {
        bool downloading = car.Keys.Any(k => CarModels.StateOf(k) == CarModelState.Downloading);
        bool missing = car.Keys.Any(CarModels.Missing);
        bool done = !downloading && !missing && car.Keys.All(CarModels.HasLocal);
        bool update = !downloading && car.Keys.Any(k => CarModels.StateOf(k) == CarModelState.UpdateAvailable);
        string state = downloading ? (car.Keys.Select(CarModels.ProgressOf).FirstOrDefault(p => p is { Total: > 0 }) is { } p ? $"Downloading {100 * p.Done / p.Total}%" : "Downloading")
            : update ? "Update available"
            : done ? "Downloaded"
            : StorageCleanup.Size(Size(car));
        var tick = Ui.Switch((_setup && done) || _picked.Contains(car.Dir), on =>
        {
            if (on) _picked.Add(car.Dir); else _picked.Remove(car.Dir);
            Fill();
        });
        tick.IsEnabled = (!_setup || missing) && !downloading && CarModels.Supported;
        tick.Content = TextFit.TipWhenTrimmed(new TextBlock { Text = car.Name, TextTrimming = TextTrimming.CharacterEllipsis });
        var caption = new TextBlock { Text = state, Style = Ui.Res<Style>("Caption"), VerticalAlignment = VerticalAlignment.Center, Margin = new Thickness(8, 0, 0, 0) };
        DockPanel.SetDock(caption, Dock.Right);
        _states[car.Dir] = caption;
        return new DockPanel { Margin = new Thickness(0, 2, 0, 2), Children = { caption, tick } };
    }

    private void Buttons()
    {
        bool can = !_app.Demo && !_busy && CarModels.Batch is null && CarModels.Supported;
        long pickedSize = _list.Where(c => _picked.Contains(c.Dir)).Sum(MissingSize);
        _getSelected.Content = Ui.IconLabel("I.Download", _picked.Count > 0 ? $"Download selected ({StorageCleanup.Size(pickedSize)})" : "Download selected");
        _getSelected.IsEnabled = can && _picked.Count > 0;
        long allSize = _list.Sum(MissingSize);
        _getAll.Content = Ui.IconLabel("I.Download", allSize > 0 ? $"Download all ({StorageCleanup.Size(allSize)})" : "Download all");
        _getAll.IsEnabled = can && allSize > 0;
        _deleteSelected.IsEnabled = can && _list.Any(c => _picked.Contains(c.Dir) && c.Keys.Any(CarModels.HasLocal));
        _getSelected.Visibility = _getAll.Visibility = _search.Visibility = CarModels.Supported && _list.Count > 0 ? Visibility.Visible : Visibility.Collapsed;
        _deleteSelected.Visibility = !_setup && _getAll.Visibility == Visibility.Visible ? Visibility.Visible : Visibility.Collapsed;
    }

    private async Task DownloadAsync(List<string> keys)
    {
        if (_busy || _app.Demo) return;
        _busy = true;
        Buttons();
        (int Done, string? FailedKey, string? Error) result;
        try { result = await CarModels.DownloadManyAsync(keys, _app.Demo); }
        finally
        {
            _busy = false;
            _picked.Clear();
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
            foreach (var key in _list.Where(c => _picked.Contains(c.Dir)).SelectMany(c => c.Keys).Where(CarModels.HasLocal).ToList()) CarModels.Delete(key);
        }
        catch (Exception ex) when (ex is System.IO.IOException or UnauthorizedAccessException)
        {
            _app.Notify("Couldn't delete", ex.Message, NoticeKind.Warning);
        }
        _picked.Clear();
        Fill();
    }
}
