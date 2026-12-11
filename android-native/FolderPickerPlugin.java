package com.iconpalettestudio.app;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayDeque;
import java.util.Locale;

@CapacitorPlugin(name = "FolderPicker")
public class FolderPickerPlugin extends Plugin {
    private static final int MAX_FILES = 2500;
    private static final int MAX_DIRS = 300;

    @PluginMethod
    public void pickFolder(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        intent.addFlags(
            Intent.FLAG_GRANT_READ_URI_PERMISSION |
            Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION
        );
        startActivityForResult(call, intent, "onFolderPicked");
    }

    @PluginMethod
    public void pickSaveFolder(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        intent.addFlags(
            Intent.FLAG_GRANT_READ_URI_PERMISSION |
            Intent.FLAG_GRANT_WRITE_URI_PERMISSION |
            Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION
        );
        startActivityForResult(call, intent, "onSaveFolderPicked");
    }

    @ActivityCallback
    private void onFolderPicked(PluginCall call, ActivityResult result) {
        if (call == null) {
            return;
        }
        if (
            result.getResultCode() != Activity.RESULT_OK ||
            result.getData() == null ||
            result.getData().getData() == null
        ) {
            JSObject ret = new JSObject();
            ret.put("cancelled", true);
            ret.put("files", new JSArray());
            call.resolve(ret);
            return;
        }

        final Uri treeUri = result.getData().getData();
        new Thread(() -> {
            try {
                JSArray files = scanTree(treeUri);
                JSObject ret = new JSObject();
                ret.put("cancelled", false);
                ret.put("files", files);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Failed to read folder: " + e.getMessage(), e);
            }
        }).start();
    }

    @ActivityCallback
    private void onSaveFolderPicked(PluginCall call, ActivityResult result) {
        if (call == null) {
            return;
        }
        if (
            result.getResultCode() != Activity.RESULT_OK ||
            result.getData() == null ||
            result.getData().getData() == null
        ) {
            JSObject ret = new JSObject();
            ret.put("cancelled", true);
            call.resolve(ret);
            return;
        }

        Uri treeUri = result.getData().getData();
        try {
            getContext()
                .getContentResolver()
                .takePersistableUriPermission(
                    treeUri,
                    Intent.FLAG_GRANT_READ_URI_PERMISSION |
                    Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                );
        } catch (Exception ignored) {
            // Some document providers do not support persistable permissions
        }

        String folderName = formatTreeDisplayName(treeUri);
        JSObject ret = new JSObject();
        ret.put("cancelled", false);
        ret.put("treeUri", treeUri.toString());
        ret.put("folderName", folderName);
        call.resolve(ret);
    }

    @PluginMethod
    public void saveFileToFolder(PluginCall call) {
        String treeUriStr = call.getString("treeUri");
        String fileName = call.getString("fileName");
        String dataStr = call.getString("data");
        String mimeType = call.getString("mimeType", "application/octet-stream");
        boolean overwrite = Boolean.TRUE.equals(call.getBoolean("overwrite", true));

        if (treeUriStr == null || treeUriStr.isEmpty() || fileName == null || dataStr == null) {
            call.reject("Missing required parameters");
            return;
        }

        new Thread(() -> {
            try {
                byte[] bytes = Base64.decode(dataStr, Base64.DEFAULT);
                Uri treeUri = Uri.parse(treeUriStr);
                ContentResolver cr = getContext().getContentResolver();
                String treeDocId = DocumentsContract.getTreeDocumentId(treeUri);
                Uri parentDocUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, treeDocId);

                Uri targetUri = null;
                if (overwrite) {
                    String existingId = findChildDocumentId(cr, treeUri, treeDocId, fileName);
                    if (existingId != null) {
                        Uri existingUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, existingId);
                        try (OutputStream os = cr.openOutputStream(existingUri, "wt")) {
                            if (os != null) {
                                os.write(bytes);
                                os.flush();
                                targetUri = existingUri;
                            }
                        } catch (Exception ignored) {
                            try {
                                DocumentsContract.deleteDocument(cr, existingUri);
                            } catch (Exception ignored2) {
                                // Ignore delete failure and create a new copy below
                            }
                        }
                    }
                }

                if (targetUri == null) {
                    Uri createdUri = DocumentsContract.createDocument(
                        cr,
                        parentDocUri,
                        mimeType != null ? mimeType : "application/octet-stream",
                        fileName
                    );
                    if (createdUri == null) {
                        call.reject("Unable to create file in selected folder");
                        return;
                    }
                    try (OutputStream os = cr.openOutputStream(createdUri, "w")) {
                        if (os == null) {
                            call.reject("Unable to open output stream");
                            return;
                        }
                        os.write(bytes);
                        os.flush();
                    }
                    targetUri = createdUri;
                }

                JSObject ret = new JSObject();
                ret.put("saved", true);
                ret.put("fileName", fileName);
                ret.put("uri", targetUri.toString());
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Failed to save file: " + e.getMessage(), e);
            }
        }).start();
    }

    @PluginMethod
    public void readFileUri(PluginCall call) {
        String uriStr = call.getString("uri");
        if (uriStr == null || uriStr.isEmpty()) {
            call.reject("Missing uri parameter");
            return;
        }

        new Thread(() -> {
            try {
                Uri uri = Uri.parse(uriStr);
                ContentResolver cr = getContext().getContentResolver();
                ByteArrayOutputStream baos = new ByteArrayOutputStream();
                try (InputStream is = cr.openInputStream(uri)) {
                    if (is == null) {
                        call.reject("Unable to open file stream");
                        return;
                    }
                    byte[] buffer = new byte[16384];
                    int read;
                    while ((read = is.read(buffer)) != -1) {
                        baos.write(buffer, 0, read);
                    }
                }
                String b64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);
                JSObject ret = new JSObject();
                ret.put("data", b64);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Failed to read file: " + e.getMessage(), e);
            }
        }).start();
    }

    private static String findChildDocumentId(
        ContentResolver cr,
        Uri treeUri,
        String parentDocId,
        String targetName
    ) {
        Uri childrenUri = DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, parentDocId);
        String[] projection = new String[] {
            DocumentsContract.Document.COLUMN_DOCUMENT_ID,
            DocumentsContract.Document.COLUMN_DISPLAY_NAME,
        };
        try (Cursor cursor = cr.query(childrenUri, projection, null, null, null)) {
            if (cursor == null) return null;
            int idIdx = cursor.getColumnIndex(DocumentsContract.Document.COLUMN_DOCUMENT_ID);
            int nameIdx = cursor.getColumnIndex(DocumentsContract.Document.COLUMN_DISPLAY_NAME);
            while (cursor.moveToNext()) {
                if (idIdx < 0 || nameIdx < 0) continue;
                String name = cursor.getString(nameIdx);
                if (targetName.equals(name)) {
                    return cursor.getString(idIdx);
                }
            }
        }
        return null;
    }

    private static String formatTreeDisplayName(Uri treeUri) {
        try {
            String docId = DocumentsContract.getTreeDocumentId(treeUri);
            if (docId != null && !docId.isEmpty()) {
                int colon = docId.indexOf(':');
                if (colon >= 0) {
                    String after = docId.substring(colon + 1);
                    return after.isEmpty() ? "Память устройства" : after;
                }
                return docId;
            }
        } catch (Exception ignored) {
            // Fallback to URI last segment
        }
        String last = treeUri.getLastPathSegment();
        return last != null && !last.isEmpty() ? last : treeUri.toString();
    }

    private JSArray scanTree(Uri treeUri) {
        ContentResolver cr = getContext().getContentResolver();
        JSArray files = new JSArray();
        ArrayDeque<String[]> queue = new ArrayDeque<>();
        queue.add(new String[] { DocumentsContract.getTreeDocumentId(treeUri), "" });

        int dirCount = 0;
        String[] projection = new String[] {
            DocumentsContract.Document.COLUMN_DOCUMENT_ID,
            DocumentsContract.Document.COLUMN_DISPLAY_NAME,
            DocumentsContract.Document.COLUMN_MIME_TYPE,
        };

        while (!queue.isEmpty() && files.length() < MAX_FILES && dirCount < MAX_DIRS) {
            String[] current = queue.poll();
            if (current == null) continue;
            String docId = current[0];
            String relPrefix = current[1];
            dirCount++;

            Uri childrenUri = DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, docId);
            try (Cursor cursor = cr.query(childrenUri, projection, null, null, null)) {
                if (cursor == null) continue;
                int idIdx = cursor.getColumnIndex(DocumentsContract.Document.COLUMN_DOCUMENT_ID);
                int nameIdx = cursor.getColumnIndex(DocumentsContract.Document.COLUMN_DISPLAY_NAME);
                int mimeIdx = cursor.getColumnIndex(DocumentsContract.Document.COLUMN_MIME_TYPE);

                while (cursor.moveToNext() && files.length() < MAX_FILES) {
                    if (idIdx < 0 || nameIdx < 0) continue;
                    String childId = cursor.getString(idIdx);
                    String name = cursor.getString(nameIdx);
                    String mime = mimeIdx >= 0 ? cursor.getString(mimeIdx) : null;
                    if (childId == null || name == null) continue;

                    if (DocumentsContract.Document.MIME_TYPE_DIR.equals(mime)) {
                        queue.add(new String[] { childId, relPrefix + name + "/" });
                        continue;
                    }

                    if (isSupportedImage(name, mime)) {
                        Uri fileUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, childId);
                        JSObject entry = new JSObject();
                        entry.put("name", name);
                        entry.put("relativePath", relPrefix + name);
                        entry.put("mimeType", mime != null && mime.startsWith("image/") ? mime : guessMime(name));
                        entry.put("uri", fileUri.toString());
                        files.put(entry);
                    }
                }
            }
        }

        return files;
    }

    private static boolean isSupportedImage(String name, String mime) {
        String lower = name.toLowerCase(Locale.ROOT);
        if (
            lower.endsWith(".png") ||
            lower.endsWith(".jpg") ||
            lower.endsWith(".jpeg") ||
            lower.endsWith(".webp")
        ) {
            return true;
        }
        return (
            "image/png".equalsIgnoreCase(mime) ||
            "image/jpeg".equalsIgnoreCase(mime) ||
            "image/webp".equalsIgnoreCase(mime)
        );
    }

    private static String guessMime(String name) {
        String lower = name.toLowerCase(Locale.ROOT);
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".webp")) return "image/webp";
        return "image/png";
    }
}
