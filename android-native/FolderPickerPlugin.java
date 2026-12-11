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
