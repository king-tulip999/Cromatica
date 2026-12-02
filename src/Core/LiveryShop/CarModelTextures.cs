using System.Buffers.Binary;
using System.Globalization;
using System.IO;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Core.LiveryShop;

internal static class CarModelTextures
{
    public const string FolderName = "textures", Basisu = "KHR_texture_basisu", Ktx2 = "image/ktx2";

    private const uint GlbMagic = 0x46546C67, JsonChunk = 0x4E4F534A, BinChunk = 0x004E4942;

    public static string PathFor(string models, string key) => Path.Combine(models, FolderName, key + ".json");

    public static byte[] WithCompressed(byte[] glb, string modelHash, string models, string key, out string? note)
    {
        note = null;
        string path = PathFor(models, key);
        if (!File.Exists(path)) return glb;
        try
        {
            if (JsonNode.Parse(File.ReadAllText(path)) is not JsonObject root || root["model"] is not JsonValue m || !m.TryGetValue(out string? hash)
                || !string.Equals(hash, modelHash, StringComparison.OrdinalIgnoreCase))
            {
                note = "its compressed textures are for another copy of the model, so its textures were left as they are";
                return glb;
            }
            var swaps = new Dictionary<int, (byte[] Bytes, string Mime)>();
            foreach (var (index, value) in root["images"] as JsonObject ?? [])
            {
                if (!int.TryParse(index, NumberStyles.None, CultureInfo.InvariantCulture, out int image) || value is not JsonValue v || !v.TryGetValue(out string? file)) continue;
                swaps[image] = (File.ReadAllBytes(Path.Combine(models, FolderName, Path.GetFileName(file))), Ktx2);
            }
            return swaps.Count == 0 ? glb : Swap(glb, swaps);
        }
        catch (Exception ex) when (ex is JsonException or IOException or UnauthorizedAccessException or InvalidDataException or InvalidOperationException)
        {
            note = "its compressed textures couldn't be read, so its textures were left as they are";
            return glb;
        }
    }

    public static bool IsCompressed(byte[] glb)
    {
        try { return Read(glb).Json["extensionsUsed"] is JsonArray used && used.Any(e => e is JsonValue v && v.TryGetValue(out string? s) && s == Basisu); }
        catch (Exception ex) when (ex is JsonException or InvalidDataException) { return false; }
    }

    public static byte[] Swap(byte[] glb, IReadOnlyDictionary<int, (byte[] Bytes, string Mime)> swaps)
    {
        var (json, bin) = Read(glb);
        var images = json["images"] as JsonArray ?? throw new InvalidDataException("The model has no pictures.");
        var views = json["bufferViews"] as JsonArray ?? throw new InvalidDataException("The model has no buffer views.");
        var replaced = new Dictionary<int, byte[]>();
        var mimes = new Dictionary<int, string>();
        foreach (var (image, (bytes, mime)) in swaps)
        {
            if (image < 0 || image >= images.Count || images[image] is not JsonObject img || img["bufferView"] is not JsonValue bv || !bv.TryGetValue(out int view))
                throw new InvalidDataException("A picture in the model is missing.");
            replaced[view] = bytes;
            img["mimeType"] = mime;
            mimes[image] = mime;
        }
        using var output = new MemoryStream(bin.Length);
        for (int i = 0; i < views.Count; i++)
        {
            if (views[i] is not JsonObject view) throw new InvalidDataException("A buffer view in the model is unreadable.");
            if ((int?)view["buffer"] is { } buffer && buffer != 0) throw new InvalidDataException("The model keeps data outside its own file.");
            int offset = (int?)view["byteOffset"] ?? 0, length = (int?)view["byteLength"] ?? 0;
            if (offset < 0 || length < 0 || offset + length > bin.Length) throw new InvalidDataException("A buffer view in the model is cut off.");
            ReadOnlySpan<byte> data = replaced.TryGetValue(i, out var swap) ? swap : bin.AsSpan(offset, length);
            while (output.Length % 8 != 0) output.WriteByte(0);
            view["byteOffset"] = output.Length;
            view["byteLength"] = data.Length;
            output.Write(data);
        }
        while (output.Length % 4 != 0) output.WriteByte(0);
        if (json["buffers"] is JsonArray { Count: > 0 } buffers && buffers[0] is JsonObject first) first["byteLength"] = output.Length;
        bool anyBasisu = false;
        foreach (var node in json["textures"] as JsonArray ?? [])
        {
            if (node is not JsonObject texture) continue;
            var extensions = texture["extensions"] as JsonObject;
            if ((int?)texture["source"] is { } source && mimes.TryGetValue(source, out var mime) && mime == Ktx2)
            {
                texture.Remove("source");
                if (extensions is null) texture["extensions"] = extensions = [];
                extensions[Basisu] = new JsonObject { ["source"] = source };
            }
            else if ((int?)extensions?[Basisu]?["source"] is { } basis && mimes.TryGetValue(basis, out var back) && back != Ktx2)
            {
                extensions!.Remove(Basisu);
                if (extensions.Count == 0) texture.Remove("extensions");
                texture["source"] = basis;
            }
            if (texture["extensions"]?[Basisu] is not null) anyBasisu = true;
        }
        foreach (string list in new[] { "extensionsUsed", "extensionsRequired" })
        {
            var names = (json[list] as JsonArray ?? []).Select(n => (string?)n).Where(n => n is not null && n != Basisu).ToList();
            if (anyBasisu) names.Add(Basisu);
            if (names.Count == 0) json.Remove(list);
            else json[list] = new JsonArray(names.Select(n => (JsonNode?)JsonValue.Create(n)).ToArray());
        }
        return Write(json, output.GetBuffer().AsSpan(0, (int)output.Length));
    }

    private static (JsonObject Json, byte[] Bin) Read(byte[] glb)
    {
        if (glb.Length < 20 || BinaryPrimitives.ReadUInt32LittleEndian(glb) != GlbMagic || BinaryPrimitives.ReadUInt32LittleEndian(glb.AsSpan(16)) != JsonChunk)
            throw new InvalidDataException("This isn't a binary glTF model.");
        int jsonLength = (int)BinaryPrimitives.ReadUInt32LittleEndian(glb.AsSpan(12));
        if (jsonLength < 2 || 20 + jsonLength > glb.Length) throw new InvalidDataException("The model's description is cut off.");
        var json = JsonNode.Parse(glb.AsSpan(20, jsonLength)) as JsonObject ?? throw new InvalidDataException("The model's description isn't an object.");
        int at = 20 + jsonLength;
        if (at + 8 > glb.Length || BinaryPrimitives.ReadUInt32LittleEndian(glb.AsSpan(at + 4)) != BinChunk) return (json, []);
        int binLength = (int)BinaryPrimitives.ReadUInt32LittleEndian(glb.AsSpan(at));
        if (at + 8 + binLength > glb.Length) throw new InvalidDataException("The model's data is cut off.");
        return (json, glb.AsSpan(at + 8, binLength).ToArray());
    }

    private static byte[] Write(JsonObject json, ReadOnlySpan<byte> bin)
    {
        byte[] text = Encoding.UTF8.GetBytes(json.ToJsonString());
        int padded = (text.Length + 3) & ~3;
        var output = new byte[20 + padded + 8 + bin.Length];
        BinaryPrimitives.WriteUInt32LittleEndian(output, GlbMagic);
        BinaryPrimitives.WriteUInt32LittleEndian(output.AsSpan(4), 2);
        BinaryPrimitives.WriteUInt32LittleEndian(output.AsSpan(8), (uint)output.Length);
        BinaryPrimitives.WriteUInt32LittleEndian(output.AsSpan(12), (uint)padded);
        BinaryPrimitives.WriteUInt32LittleEndian(output.AsSpan(16), JsonChunk);
        text.CopyTo(output, 20);
        output.AsSpan(20 + text.Length, padded - text.Length).Fill((byte)' ');
        int at = 20 + padded;
        BinaryPrimitives.WriteUInt32LittleEndian(output.AsSpan(at), (uint)bin.Length);
        BinaryPrimitives.WriteUInt32LittleEndian(output.AsSpan(at + 4), BinChunk);
        bin.CopyTo(output.AsSpan(at + 8));
        return output;
    }
}
