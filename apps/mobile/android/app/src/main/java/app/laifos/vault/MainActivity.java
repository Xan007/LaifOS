package app.laifos.vault;

import android.content.Intent;
import android.os.Bundle;
import android.os.Build;
import android.view.ViewGroup;
import android.view.WindowManager;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import app.laifos.vault.widget.LaifosWidgetBridge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onNewIntent(Intent intent) {
        ShareReceiverPlugin.handleIntent(intent);
        super.onNewIntent(intent);
        // Capacitor has forwarded the event. Do not replay an old link after recreation.
        setIntent(new Intent(Intent.ACTION_MAIN));
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        ShareReceiverPlugin.handleIntent(getIntent());
        registerPlugin(LaifosWidgetBridge.class);
        registerPlugin(SystemBarsPlugin.class);
        registerPlugin(UpdatesPlugin.class);
        registerPlugin(ShareReceiverPlugin.class);
        registerPlugin(KeepAwakePlugin.class);
        registerPlugin(WorkoutAudioFocusPlugin.class);
        registerPlugin(VaultBiometrics.class);
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        if (bridge == null) return;
        bridge.getWebView().getSettings().setAllowFileAccess(false);
        if (Build.VERSION.SDK_INT >= 35) {
            // Apply one set of insets, including the IME, before WebView layout.
            ViewCompat.setOnApplyWindowInsetsListener(bridge.getWebView(), (view, insets) -> {
                Insets safe = insets.getInsets(WindowInsetsCompat.Type.systemBars()
                    | WindowInsetsCompat.Type.displayCutout() | WindowInsetsCompat.Type.ime());
                ViewGroup.MarginLayoutParams layout = (ViewGroup.MarginLayoutParams) view.getLayoutParams();
                if (layout.leftMargin != safe.left || layout.topMargin != safe.top ||
                    layout.rightMargin != safe.right || layout.bottomMargin != safe.bottom) {
                    layout.setMargins(safe.left, safe.top, safe.right, safe.bottom);
                    view.setLayoutParams(layout);
                }
                return WindowInsetsCompat.CONSUMED;
            });
            ViewCompat.requestApplyInsets(bridge.getWebView());
        }
    }
}
