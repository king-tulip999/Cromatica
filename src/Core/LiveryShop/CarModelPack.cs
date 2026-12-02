using System.IO;
using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace Core.LiveryShop;

internal static class CarModelPack
{
    public const string Extension = ".cvm";
    private static readonly byte[] Magic = "CVM1"u8.ToArray();
    private const int NonceSize = 12, TagSize = 16;
    private static readonly byte[] Salt = "graphica car model pack v1"u8.ToArray();

    public static byte[] DeriveKey(ReadOnlySpan<byte> secret)
    {
        var mixed = new byte[secret.Length + Salt.Length];
        secret.CopyTo(mixed);
        Salt.CopyTo(mixed, secret.Length);
        return SHA256.HashData(mixed);
    }

    public static byte[] Seal(byte[] glb, byte[] key)
    {
        byte[] plain;
        using (var packed = new MemoryStream())
        {
            using (var brotli = new BrotliStream(packed, CompressionLevel.Optimal, leaveOpen: true))
                brotli.Write(glb);
            plain = packed.ToArray();
        }
        var output = new byte[Magic.Length + NonceSize + TagSize + plain.Length];
        Magic.CopyTo(output, 0);
        var nonce = output.AsSpan(Magic.Length, NonceSize);
        RandomNumberGenerator.Fill(nonce);
        using var aes = new AesGcm(key, TagSize);
        aes.Encrypt(nonce, plain, output.AsSpan(Magic.Length + NonceSize + TagSize), output.AsSpan(Magic.Length + NonceSize, TagSize), Magic);
        return output;
    }

    public static byte[] Open(byte[] pack, byte[] key)
    {
        int head = Magic.Length + NonceSize + TagSize;
        if (pack.Length < head || !pack.AsSpan(0, Magic.Length).SequenceEqual(Magic))
            throw new InvalidDataException("This isn't a Graphica car model file.");
        var plain = new byte[pack.Length - head];
        try
        {
            using var aes = new AesGcm(key, TagSize);
            aes.Decrypt(pack.AsSpan(Magic.Length, NonceSize), pack.AsSpan(head), pack.AsSpan(Magic.Length + NonceSize, TagSize), plain, Magic);
        }
        catch (CryptographicException ex)
        {
            throw new InvalidDataException("The car model file is damaged or from another build.", ex);
        }
        using var source = new BrotliStream(new MemoryStream(plain), CompressionMode.Decompress);
        var header = new byte[12];
        source.ReadExactly(header);
        uint length = BitConverter.ToUInt32(header, 8);
        if (BitConverter.ToUInt32(header, 0) == GlbMagic && length >= header.Length && length <= Array.MaxLength)
        {
            var exact = new byte[length];
            header.CopyTo(exact, 0);
            source.ReadExactly(exact.AsSpan(header.Length));
            return exact;
        }
        using var glb = new MemoryStream();
        glb.Write(header);
        source.CopyTo(glb);
        return glb.ToArray();
    }

    private const uint GlbMagic = 0x46546C67;

    public static string Hash(byte[] bytes) => Convert.ToHexString(SHA256.HashData(bytes)).ToLowerInvariant();

    public static bool IsKey(string key) =>
        key.Length is > 0 and < 80 && key.All(c => char.IsAsciiLetterOrDigit(c) || c is '_' or '-' or '.' or ' ') && key.Trim('.', ' ').Length > 0 && key == key.Trim();

    public static bool IsFile(string file) => IsKey(file) && !file.Contains(' ');

    public static string FileFor(string key) => key.Replace(' ', '_') + Extension;

    public static (string Car, string? Variant) Split(string key)
    {
        int dot = key.IndexOf('.');
        return dot > 0 && dot < key.Length - 1 ? (key[..dot], key[(dot + 1)..]) : (key, null);
    }

    public static string VariantName(string variant) => variant.Length == 0 ? variant : char.ToUpperInvariant(variant[0]) + variant[1..];
}

internal sealed record CarModelEntry(string Key, string File, long Size, string Sha256, int Version, string? Label = null);

internal static class CarModelManifest
{
    public const string FileName = "models.json";
    public const int LabelLength = 40;

    public static List<CarModelEntry> Parse(string json)
    {
        var list = new List<CarModelEntry>();
        using var doc = JsonDocument.Parse(json);
        if (!doc.RootElement.TryGetProperty("models", out var models) || models.ValueKind != JsonValueKind.Array) return list;
        foreach (var m in models.EnumerateArray())
        {
            if (m.ValueKind != JsonValueKind.Object) continue;
            string? key = Str(m, "key"), file = Str(m, "file"), sha = Str(m, "sha256");
            if (key is null || file is null || sha is null || !CarModelPack.IsKey(key) || !CarModelPack.IsFile(file) || sha.Length != 64) continue;
            long size = m.TryGetProperty("size", out var s) && s.TryGetInt64(out long n) ? n : 0;
            int version = m.TryGetProperty("version", out var v) && v.TryGetInt32(out int k) ? k : 1;
            if (list.Any(e => e.Key.Equals(key, StringComparison.OrdinalIgnoreCase))) continue;
            string? label = Str(m, "label")?.Trim();
            list.Add(new CarModelEntry(key, file, size, sha.ToLowerInvariant(), version, string.IsNullOrEmpty(label) || label.Length > LabelLength ? null : label));
        }
        return list;
    }

    public static string Write(IEnumerable<CarModelEntry> entries)
    {
        var models = entries.OrderBy(e => e.Key, StringComparer.OrdinalIgnoreCase)
            .Select(e =>
            {
                var m = new Dictionary<string, object> { ["key"] = e.Key, ["file"] = e.File, ["size"] = e.Size, ["sha256"] = e.Sha256, ["version"] = e.Version };
                if (e.Label is { } label) m["label"] = label;
                return m;
            });
        return JsonSerializer.Serialize(new { models }, new JsonSerializerOptions { WriteIndented = true });
    }

    public static bool Trusted(string json, string signature, string publicKey = Services.UpdateService.ReleaseKey) =>
        Services.UpdateService.SignedByRelease(SHA256.HashData(Encoding.UTF8.GetBytes(json)), signature, publicKey);

    private static string? Str(JsonElement e, string key) => e.TryGetProperty(key, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
}
