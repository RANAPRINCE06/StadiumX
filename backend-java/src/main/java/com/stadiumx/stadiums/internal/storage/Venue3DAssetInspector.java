package com.stadiumx.stadiums.internal.storage;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.stadiumx.stadiums.api.dto.Venue3DModelFormat;
import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.springframework.stereotype.Component;

/**
 * Inspects and structurally validates uploaded or stored GLB/GLTF 2.0 assets.
 * Checks binary magic headers, chunk alignment, glTF 2.0 JSON root structure,
 * and unsafe buffer/image URIs without trusting filename extensions alone.
 */
@Component
public class Venue3DAssetInspector {

    private static final int GLB_MAGIC_LE = 0x46546C67; // "glTF"
    private static final int GLB_VERSION_2 = 2;
    private static final int GLB_CHUNK_JSON_LE = 0x4E4F534A; // "JSON"
    private static final int MAX_JSON_INSPECT_BYTES = 16 * 1024 * 1024; // 16 MiB cap on JSON chunk parsing

    private final ObjectMapper objectMapper;

    public Venue3DAssetInspector(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    public record InspectionReport(
            boolean valid,
            Venue3DModelFormat detectedFormat,
            List<String> errors,
            List<String> warnings
    ) {
    }

    public InspectionReport inspectStream(
            InputStream stream,
            long expectedByteLength,
            String filenameHint,
            String contentTypeHint
    ) {
        List<String> errors = new ArrayList<>();
        List<String> warnings = new ArrayList<>();

        if (expectedByteLength <= 0) {
            errors.add("Uploaded 3D asset is empty (0 bytes).");
            return new InspectionReport(false, null, errors, warnings);
        }

        byte[] header = new byte[12];
        int headerRead;
        try {
            headerRead = readAtMost(stream, header);
        } catch (IOException ex) {
            errors.add("Unable to read 3D asset stream header: " + ex.getMessage());
            return new InspectionReport(false, null, errors, warnings);
        }

        if (headerRead >= 4 && isGlbMagic(header)) {
            return inspectGlb(header, headerRead, stream, expectedByteLength, errors, warnings);
        }

        String lowerName = filenameHint != null ? filenameHint.trim().toLowerCase(Locale.ROOT) : "";
        String lowerType = contentTypeHint != null ? contentTypeHint.trim().toLowerCase(Locale.ROOT) : "";
        if (lowerName.endsWith(".glb") || "model/gltf-binary".equals(lowerType)) {
            errors.add("File claims GLB format/extension but lacks valid binary glTF 2.0 magic header ('glTF').");
            return new InspectionReport(false, Venue3DModelFormat.GLB, errors, warnings);
        }

        if (lowerName.endsWith(".gltf") || "model/gltf+json".equals(lowerType) || lowerType.contains("json")) {
            return inspectGltf(header, headerRead, stream, expectedByteLength, errors, warnings);
        }

        errors.add("Unsupported 3D asset signature or format. Only valid GLB (glTF 2.0 binary) and GLTF (glTF 2.0 JSON) assets are supported.");
        return new InspectionReport(false, null, errors, warnings);
    }

    private InspectionReport inspectGlb(
            byte[] header,
            int headerRead,
            InputStream restStream,
            long expectedByteLength,
            List<String> errors,
            List<String> warnings
    ) {
        if (headerRead < 12 || expectedByteLength < 20) {
            errors.add("Malformed GLB container: truncated 12-byte glTF binary header.");
            return new InspectionReport(false, Venue3DModelFormat.GLB, errors, warnings);
        }

        ByteBuffer buf = ByteBuffer.wrap(header).order(ByteOrder.LITTLE_ENDIAN);
        int magic = buf.getInt(0);
        int version = buf.getInt(4);
        long declaredLength = Integer.toUnsignedLong(buf.getInt(8));

        if (magic != GLB_MAGIC_LE) {
            errors.add("Invalid GLB magic header.");
            return new InspectionReport(false, Venue3DModelFormat.GLB, errors, warnings);
        }
        if (version != GLB_VERSION_2) {
            errors.add("Unsupported GLB version " + version + "; only glTF 2.0 is supported.");
            return new InspectionReport(false, Venue3DModelFormat.GLB, errors, warnings);
        }
        if (declaredLength != expectedByteLength) {
            errors.add("GLB container length header (" + declaredLength + " bytes) does not match stored byte count (" + expectedByteLength + " bytes).");
            return new InspectionReport(false, Venue3DModelFormat.GLB, errors, warnings);
        }

        byte[] chunkHeader = new byte[8];
        try {
            int chunkHeaderRead = readAtMost(restStream, chunkHeader);
            if (chunkHeaderRead < 8) {
                errors.add("Malformed GLB container: missing first chunk header.");
                return new InspectionReport(false, Venue3DModelFormat.GLB, errors, warnings);
            }
            ByteBuffer chunkBuf = ByteBuffer.wrap(chunkHeader).order(ByteOrder.LITTLE_ENDIAN);
            long jsonChunkLength = Integer.toUnsignedLong(chunkBuf.getInt(0));
            int jsonChunkType = chunkBuf.getInt(4);

            if (jsonChunkType != GLB_CHUNK_JSON_LE) {
                errors.add("Invalid GLB layout: first chunk must be JSON.");
                return new InspectionReport(false, Venue3DModelFormat.GLB, errors, warnings);
            }
            if (jsonChunkLength <= 0 || jsonChunkLength > MAX_JSON_INSPECT_BYTES || 20L + jsonChunkLength > expectedByteLength) {
                errors.add("Invalid GLB JSON chunk length: " + jsonChunkLength);
                return new InspectionReport(false, Venue3DModelFormat.GLB, errors, warnings);
            }

            byte[] jsonBytes = restStream.readNBytes((int) jsonChunkLength);
            if (jsonBytes.length != jsonChunkLength) {
                errors.add("Truncated GLB JSON chunk payload.");
                return new InspectionReport(false, Venue3DModelFormat.GLB, errors, warnings);
            }

            String jsonText = new String(jsonBytes, StandardCharsets.UTF_8).trim();
            validateGltfJsonStructure(jsonText, true, errors, warnings);
        } catch (IOException ex) {
            errors.add("Failed reading GLB JSON chunk: " + ex.getMessage());
        }

        return new InspectionReport(errors.isEmpty(), Venue3DModelFormat.GLB, errors, warnings);
    }

    private InspectionReport inspectGltf(
            byte[] header,
            int headerRead,
            InputStream restStream,
            long expectedByteLength,
            List<String> errors,
            List<String> warnings
    ) {
        if (expectedByteLength > MAX_JSON_INSPECT_BYTES) {
            errors.add("GLTF JSON manifest exceeds 16 MiB structural inspection limit.");
            return new InspectionReport(false, Venue3DModelFormat.GLTF, errors, warnings);
        }

        try {
            byte[] tail = restStream.readAllBytes();
            byte[] combined = new byte[headerRead + tail.length];
            System.arraycopy(header, 0, combined, 0, headerRead);
            System.arraycopy(tail, 0, combined, headerRead, tail.length);

            String jsonText = new String(combined, StandardCharsets.UTF_8).trim();
            validateGltfJsonStructure(jsonText, false, errors, warnings);
        } catch (IOException ex) {
            errors.add("Failed reading GLTF JSON payload: " + ex.getMessage());
        }

        return new InspectionReport(errors.isEmpty(), Venue3DModelFormat.GLTF, errors, warnings);
    }

    private void validateGltfJsonStructure(
            String jsonText,
            boolean isBinaryGlb,
            List<String> errors,
            List<String> warnings
    ) {
        JsonNode root;
        try {
            root = objectMapper.readTree(jsonText);
        } catch (IOException ex) {
            errors.add("Malformed glTF JSON metadata: " + ex.getMessage());
            return;
        }

        if (root == null || !root.isObject()) {
            errors.add("glTF root payload must be a JSON object.");
            return;
        }

        JsonNode assetNode = root.path("asset");
        String version = assetNode.path("version").asText("").trim();
        if (!version.startsWith("2.")) {
            errors.add("glTF asset.version must be 2.x (found '" + version + "').");
        }

        JsonNode scenes = root.path("scenes");
        JsonNode nodes = root.path("nodes");
        JsonNode meshes = root.path("meshes");
        if ((!scenes.isArray() || scenes.isEmpty())
                && (!nodes.isArray() || nodes.isEmpty())
                && (!meshes.isArray() || meshes.isEmpty())) {
            warnings.add("glTF scene graph contains no scenes, nodes, or meshes.");
        }

        JsonNode extensionsRequired = root.path("extensionsRequired");
        if (extensionsRequired.isArray()) {
            for (JsonNode ext : extensionsRequired) {
                if ("KHR_draco_mesh_compression".equals(ext.asText())) {
                    warnings.add("Asset requires KHR_draco_mesh_compression; verify same-origin Draco decoder availability.");
                }
            }
        }

        checkResourceUris(root.path("buffers"), isBinaryGlb, "buffer", errors, warnings);
        checkResourceUris(root.path("images"), isBinaryGlb, "image", errors, warnings);
    }

    private void checkResourceUris(
            JsonNode arrayNode,
            boolean isBinaryGlb,
            String kind,
            List<String> errors,
            List<String> warnings
    ) {
        if (!arrayNode.isArray()) {
            return;
        }
        for (JsonNode entry : arrayNode) {
            if (!entry.hasNonNull("uri")) {
                continue;
            }
            String uri = entry.get("uri").asText("").trim();
            if (uri.isEmpty()) {
                continue;
            }
            String lower = uri.toLowerCase(Locale.ROOT);
            if (lower.startsWith("http://")
                    || lower.startsWith("https://")
                    || lower.startsWith("file:")
                    || lower.startsWith("javascript:")
                    || uri.contains("..")) {
                errors.add("Embedded glTF " + kind + " contains disallowed external or traversal URI: " + uri);
            } else if (!lower.startsWith("data:") && !isBinaryGlb) {
                warnings.add("Standalone GLTF references relative external " + kind + " URI '" + uri
                        + "'; prefer self-contained GLB or embedded data URIs for single-file delivery.");
            }
        }
    }

    private boolean isGlbMagic(byte[] bytes) {
        return bytes.length >= 4
                && bytes[0] == 'g'
                && bytes[1] == 'l'
                && bytes[2] == 'T'
                && bytes[3] == 'F';
    }

    private int readAtMost(InputStream in, byte[] target) throws IOException {
        int offset = 0;
        while (offset < target.length) {
            int read = in.read(target, offset, target.length - offset);
            if (read == -1) {
                break;
            }
            offset += read;
        }
        return offset;
    }
}
