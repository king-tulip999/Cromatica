using System.Buffers.Binary;
using System.IO;
using System.Text;
using System.Text.Json.Nodes;

namespace Core.LiveryShop;

internal static class CarModelBake
{
    public const string FolderName = "bake", ExtrasKey = "graphicaBake";

    private const uint GlbMagic = 0x46546C67, JsonChunk = 0x4E4F534A;

    public static string PathFor(string models, string key) => Path.Combine(models, FolderName, key + ".json");

    public static JsonObject? Read(string json, string modelHash)
    {
        if (JsonNode.Parse(json) is not JsonObject root) return null;
        bool sameModel = root["model"] is JsonValue m && m.TryGetValue(out string? hash) && string.Equals(hash, modelHash, StringComparison.OrdinalIgnoreCase);
        return sameModel && root["bake"] is JsonObject bake && bake["v"] is JsonValue ? bake.DeepClone().AsObject() : null;
    }

    public static byte[] WithBake(byte[] glb, string modelHash, string bakePath, out string? note)
    {
        note = null;
        if (!File.Exists(bakePath))
        {
            note = "not baked, so it opens slower (Publish Graphica bakes it)";
            return glb;
        }
        JsonObject? bake;
        try { bake = Read(File.ReadAllText(bakePath), modelHash); }
        catch (System.Text.Json.JsonException) { bake = null; }
        if (bake is null)
        {
            note = "its bake is for another copy of the model, so it was left out";
            return glb;
        }
        return Embed(glb, bake);
    }

    public static byte[] Embed(byte[] glb, JsonObject bake)
    {
        if (glb.Length < 20 || BinaryPrimitives.ReadUInt32LittleEndian(glb) != GlbMagic || BinaryPrimitives.ReadUInt32LittleEndian(glb.AsSpan(16)) != JsonChunk)
            throw new InvalidDataException("This isn't a binary glTF model.");
        int jsonLength = (int)BinaryPrimitives.ReadUInt32LittleEndian(glb.AsSpan(12));
        if (jsonLength < 2 || 20 + jsonLength > glb.Length) throw new InvalidDataException("The model's description is cut off.");
        var root = JsonNode.Parse(glb.AsSpan(20, jsonLength)) as JsonObject ?? throw new InvalidDataException("The model's description isn't an object.");
        var extras = root["extras"] as JsonObject;
        if (extras is null) root["extras"] = extras = new JsonObject();
        extras[ExtrasKey] = bake;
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
}
