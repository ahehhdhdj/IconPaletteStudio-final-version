package com.iconpalettestudio.app;

import android.os.Build;
import android.os.Bundle;
import android.view.Display;
import android.view.Window;
import android.view.WindowManager;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(FolderPickerPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        enableHighRefreshRate();
    }

    @Override
    public void onResume() {
        super.onResume();
        enableHighRefreshRate();
    }

    private void enableHighRefreshRate() {
        Window window = getWindow();
        if (window == null) return;

        window.addFlags(WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED);

        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return;

        Display display = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                ? getDisplay()
                : getWindowManager().getDefaultDisplay();
        if (display == null) return;

        Display.Mode currentMode = display.getMode();
        Display.Mode[] supportedModes = display.getSupportedModes();
        if (supportedModes == null || supportedModes.length == 0) return;

        Display.Mode bestMode = currentMode;
        for (Display.Mode mode : supportedModes) {
            boolean sameResolution =
                    mode.getPhysicalWidth() == currentMode.getPhysicalWidth()
                            && mode.getPhysicalHeight() == currentMode.getPhysicalHeight();
            if (sameResolution && mode.getRefreshRate() > bestMode.getRefreshRate()) {
                bestMode = mode;
            }
        }

        WindowManager.LayoutParams params = window.getAttributes();
        params.preferredDisplayModeId = bestMode.getModeId();
        params.preferredRefreshRate = bestMode.getRefreshRate();
        window.setAttributes(params);
    }
}
