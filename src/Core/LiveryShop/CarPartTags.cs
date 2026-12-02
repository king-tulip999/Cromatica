using System.Buffers.Binary;
using System.IO;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Core.LiveryShop;

internal sealed record CarPartTag(int Draw, int Island, string Tag);

internal static class CarPartTags
{
    public const string FolderName = "tags";
    public const int IslandVersion = 1;
    public const string ExtrasKey = "graphicaParts", StaleKey = "graphicaPartsStale";

    public static readonly IReadOnlyList<string> Kinds = ["headlight", "taillight", "brakelight", "indicator", "ledstrip", "dashscreen", "buttons", "mirror", "numberboard"];

    private const uint GlbMagic = 0x46546C67, JsonChunk = 0x4E4F534A;

    public static string PathFor(string models, string key) => Path.Combine(models, FolderName, key + ".json");

    public static List<CarPartTag> Parse(JsonElement parts)
    {
        var found = new Dictionary<(int, int), CarPartTag>();
        if (parts.ValueKind != JsonValueKind.Array) return [];
        foreach (var p in parts.EnumerateArray())
        {
            if (p.ValueKind != JsonValueKind.Object) continue;
            if (!p.TryGetProperty("draw", out var d) || d.ValueKind != JsonValueKind.Number || !d.TryGetInt32(out int draw) || draw < 0) continue;
            if (!p.TryGetProperty("island", out var i) || i.ValueKind != JsonValueKind.Number || !i.TryGetInt32(out int island) || island < -1) continue;
            if (!p.TryGetProperty("tag", out var t) || t.ValueKind != JsonValueKind.String || t.GetString() is not { } tag || !Kinds.Contains(tag)) continue;
            found[(draw, island)] = new CarPartTag(draw, island, tag);
        }
        return found.Values.OrderBy(p => p.Draw).ThenBy(p => p.Island).ToList();
    }

    public static string WriteFile(string modelHash, IEnumerable<CarPartTag> parts) =>
        JsonSerializer.Serialize(new { model = modelHash, v = IslandVersion, parts = parts.Select(p => new { draw = p.Draw, island = p.Island, tag = p.Tag }) }, new JsonSerializerOptions { WriteIndented = true });

    public static (List<CarPartTag> Parts, bool Stale) ReadFile(string json, string modelHash)
    {
        using var doc = JsonDocument.Parse(json);
        var root = doc.RootElement;
        if (root.ValueKind != JsonValueKind.Object || !root.TryGetProperty("parts", out var parts)) return ([], false);
        var list = Parse(parts);
        bool sameModel = root.TryGetProperty("model", out var m) && m.ValueKind == JsonValueKind.String && string.Equals(m.GetString(), modelHash, StringComparison.OrdinalIgnoreCase);
        bool sameIslands = root.TryGetProperty("v", out var v) && v.ValueKind == JsonValueKind.Number && v.TryGetInt32(out int n) && n == IslandVersion;
        return sameModel && sameIslands ? (list, false) : ([], list.Count > 0);
    }

    public static byte[] Embed(byte[] glb, IReadOnlyList<CarPartTag> parts, bool stale = false)
    {
        if (glb.Length < 20 || BinaryPrimitives.ReadUInt32LittleEndian(glb) != GlbMagic || BinaryPrimitives.ReadUInt32LittleEndian(glb.AsSpan(16)) != JsonChunk)
            throw new InvalidDataException("This isn't a binary glTF model.");
        int jsonLength = (int)BinaryPrimitives.ReadUInt32LittleEndian(glb.AsSpan(12));
        if (jsonLength < 2 || 20 + jsonLength > glb.Length) throw new InvalidDataException("The model's description is cut off.");
        var root = JsonNode.Parse(glb.AsSpan(20, jsonLength)) as JsonObject ?? throw new InvalidDataException("The model's description isn't an object.");
        var extras = root["extras"] as JsonObject;
        if (extras is null) root["extras"] = extras = new JsonObject();
        extras.Remove(ExtrasKey);
        extras.Remove(StaleKey);
        if (parts.Count > 0)
            extras[ExtrasKey] = new JsonObject
            {
                ["v"] = IslandVersion,
                ["parts"] = new JsonArray(parts.Select(p => (JsonNode)new JsonObject { ["draw"] = p.Draw, ["island"] = p.Island, ["tag"] = p.Tag }).ToArray()),
            };
        if (stale) extras[StaleKey] = true;
        byte[] text = Encoding.UTF8.GetBytes(root.ToJsonString());
        int padded = (text.Length + 3) & ~3;
        int rest = glb.Length - 20 - jsonLength;
        var output = new byte[20 + padded + rest];
        BinaryPrimitives.WriteUInt32LittleEndian(output, GlbMagic);
        BinaryPrimitives.WriteUInt32LittleEndian(output.AsSpan(4), BinaryPrimitives.ReadUInt32LittleEndian(glb.AsSpan(4)));
        BinaryPrimitives.WriteUInt32LittleEndian(output.AsSpan(8), (uint)output.Length);
        BinaryPrimitives.WriteUInt32LittleEndian(output.AsSpan(12), (uint)padded);
        BinaryPrimitives.WriteUInt32LittleEndian(output.AsSpan(16), JsonChunk);
        text.CopyTo(output, 20);
        output.AsSpan(20 + text.Length, padded - text.Length).Fill((byte)' ');
        glb.AsSpan(20 + jsonLength).CopyTo(output.AsSpan(20 + padded));
        return output;
    }

    public static byte[] WithTags(byte[] glb, string? tagsPath, bool markStale, out string? note)
    {
        note = null;
        if (tagsPath is null || !File.Exists(tagsPath)) return glb;
        var (parts, stale) = ReadFile(File.ReadAllText(tagsPath), CarModelPack.Hash(glb));
        if (stale) note = "its part tags are for an older capture, so they were left out";
        bool flag = stale && markStale;
        return parts.Count == 0 && !flag ? glb : Embed(glb, parts, flag);
    }
}
