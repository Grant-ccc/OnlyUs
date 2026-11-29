package app.byourside.companion;

import android.view.View;
import android.view.ViewTreeObserver;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "KeyboardState")
public class KeyboardStatePlugin extends Plugin {
    private View root;
    private ViewTreeObserver.OnGlobalLayoutListener listener;
    private Boolean visible;

    @Override public void load() {
        getActivity().runOnUiThread(() -> {
            root = getActivity().getWindow().getDecorView();
            listener = () -> {
                WindowInsetsCompat insets = ViewCompat.getRootWindowInsets(root);
                if (insets == null) return;
                boolean next = insets.isVisible(WindowInsetsCompat.Type.ime());
                if (visible != null && visible == next) return;
                visible = next;
                JSObject state = new JSObject();
                state.put("visible", next);
                // Retain the latest state until the page attaches its first listener.
                notifyListeners("visibilityChanged", state, true);
            };
            root.getViewTreeObserver().addOnGlobalLayoutListener(listener);
            listener.onGlobalLayout();
        });
    }

    @Override protected void handleOnDestroy() {
        getActivity().runOnUiThread(() -> {
            if (root != null && listener != null)
                root.getViewTreeObserver().removeOnGlobalLayoutListener(listener);
        });
    }
}
