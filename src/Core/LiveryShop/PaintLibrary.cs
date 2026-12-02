using System.IO;
using System.Text.RegularExpressions;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using Core.Services;
using Core.SimRacing;
using Core.SimRacing.IracingFiles;

namespace Core.LiveryShop;

internal static partial class PaintLibrary
{
    public sealed record Entry(string File, string? Spec, long Owner, bool Team, bool Numbers, string? Name, string Changed, bool Mine);

    private const int ThumbSize = 192, ThumbCap = 160;
    private static readonly Dictionary<string, (long Stamp, byte[] Png)> Thumbs = new(StringComparer.OrdinalIgnoreCase);
    private static readonly LinkedList<string> ThumbOrder = new();

    [GeneratedRegex(@"^car(?<num>_num)?(?<spec>_spec)?(?<team>_team)?_(?<id>\d{1,10})\.tga$", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex Parts();

    public static List<Entry> List(string car, long? member)
    {
        if (Folder(car) is not { } folder || !Directory.Exists(folder)) return [];
        List<FileInfo> files;
        try { files = new DirectoryInfo(folder).EnumerateFiles("car_*.tga").Where(f => IracingPaint.IsPaintFile(f.Name)).ToList(); }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { return []; }
        var names = new HashSet<string>(files.Select(f => f.Name), StringComparer.OrdinalIgnoreCase);
        var drivers = Drivers(car);
        var list = new List<Entry>();
        foreach (var file in files)
        {
            var m = Parts().Match(file.Name);
            if (!m.Success || m.Groups["spec"].Success) continue;
            bool team = m.Groups["team"].Success;
            long owner = long.Parse(m.Groups["id"].Value, System.Globalization.CultureInfo.InvariantCulture);
            string spec = $"car_spec_{(team ? "team_" : "")}{m.Groups["id"].Value}.tga";
            drivers.TryGetValue((team, owner), out var name);
            list.Add(new Entry(file.Name, names.Contains(spec) ? spec : null, owner, team, m.Groups["num"].Success, name,
                Dates.Day(file.LastWriteTime), !team && owner == member));
        }
        return list.OrderByDescending(e => e.Mine).ThenBy(e => e.Name is null).ThenBy(e => e.Name ?? "", StringComparer.CurrentCultureIgnoreCase).ThenBy(e => e.Owner).ToList();
    }

    public static string? PathOf(string car, string file)
    {
        if (!IracingPaint.IsPaintFile(file) || Folder(car) is not { } folder) return null;
        string path = Path.Combine(folder, file);
        return File.Exists(path) ? path : null;
    }

    public static byte[]? Thumb(string path)
    {
        var info = new FileInfo(path);
        long stamp = info.LastWriteTimeUtc.Ticks ^ info.Length;
        lock (Thumbs)
            if (Thumbs.TryGetValue(path, out var hit) && hit.Stamp == stamp) return hit.Png;
        byte[]? png = Shrink(File.ReadAllBytes(path));
        if (png is null) return null;
        lock (Thumbs)
        {
            if (!Thumbs.ContainsKey(path)) ThumbOrder.AddLast(path);
            Thumbs[path] = (stamp, png);
            while (ThumbOrder.Count > ThumbCap)
            {
                Thumbs.Remove(ThumbOrder.First!.Value);
                ThumbOrder.RemoveFirst();
            }
        }
        return png;
    }

    private static string? Folder(string car) =>
        IracingPaint.Folder is { } paint && IracingPaint.IsCarDir(car) ? Path.Combine(paint, car) : null;

    private static Dictionary<(bool Team, long Id), string> Drivers(string car)
    {
        var found = new Dictionary<(bool, long), string>();
        if (IracingPaths.FindDocumentsFolder() is not { } documents) return found;
        string telemetry = Path.Combine(documents, "telemetry");
        if (!Directory.Exists(telemetry)) return found;
        try
        {
            var recent = new DirectoryInfo(telemetry).EnumerateFiles(car + "_*.ibt").OrderByDescending(f => f.LastWriteTimeUtc).Take(6);
            foreach (var file in recent)
            {
                if (LiveryPictures.Session(file.FullName) is not { } session) continue;
                foreach (var driver in session.Drivers)
                {
                    if (driver.UserId > 0 && driver.Name.Length > 0) found.TryAdd((false, driver.UserId), driver.Name);
                    if (driver.TeamId > 0 && driver.TeamName.Length > 0) found.TryAdd((true, driver.TeamId), driver.TeamName);
                }
            }
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException) { }
        return found;
    }

    internal static (int Width, int Height, byte[] Bgra)? ReadTga(byte[] b)
    {
        if (b.Length < 18 || b[1] != 0) return null;
        int type = b[2], width = b[12] | b[13] << 8, height = b[14] | b[15] << 8, bpp = b[16], desc = b[17];
        if (type is not (2 or 3 or 10 or 11) || bpp is not (8 or 24 or 32) || width == 0 || height == 0 || (long)width * height > 8192L * 8192) return null;
        bool gray = type is 3 or 11, rle = type >= 9;
        int size = bpp / 8, count = width * height, p = 18 + b[0], i = 0;
        var px = new byte[count * 4];
        void Put(int o)
        {
            int q = i * 4;
            if (gray) { px[q] = px[q + 1] = px[q + 2] = b[o]; px[q + 3] = 255; }
            else { px[q] = b[o]; px[q + 1] = b[o + 1]; px[q + 2] = b[o + 2]; px[q + 3] = 255; }
            i++;
        }
        while (i < count)
        {
            if (!rle)
            {
                if (p + size > b.Length) return null;
                Put(p);
                p += size;
                continue;
            }
            if (p >= b.Length) return null;
            int head = b[p++], run = (head & 127) + 1;
            if ((head & 128) != 0)
            {
                if (p + size > b.Length) return null;
                for (int k = 0; k < run && i < count; k++) Put(p);
                p += size;
            }
            else
                for (int k = 0; k < run && i < count; k++)
                {
                    if (p + size > b.Length) return null;
                    Put(p);
                    p += size;
                }
        }
        if ((desc & 0x20) == 0)
        {
            int stride = width * 4;
            var row = new byte[stride];
            for (int y = 0; y < height / 2; y++)
            {
                int top = y * stride, bottom = (height - 1 - y) * stride;
                Buffer.BlockCopy(px, top, row, 0, stride);
                Buffer.BlockCopy(px, bottom, px, top, stride);
                Buffer.BlockCopy(row, 0, px, bottom, stride);
            }
        }
        return (width, height, px);
    }

    private static byte[]? Shrink(byte[] tga)
    {
        if (ReadTga(tga) is not { } picture) return null;
        var (width, height, px) = picture;
        var source = BitmapSource.Create(width, height, 96, 96, PixelFormats.Bgra32, null, px, width * 4);
        double scale = (double)ThumbSize / Math.Max(width, height);
        var small = new TransformedBitmap(source, new ScaleTransform(scale, scale));
        RenderOptions.SetBitmapScalingMode(small, BitmapScalingMode.HighQuality);
        var encoder = new PngBitmapEncoder();
        encoder.Frames.Add(BitmapFrame.Create(small));
        using var stream = new MemoryStream();
        encoder.Save(stream);
        return stream.ToArray();
    }
}
