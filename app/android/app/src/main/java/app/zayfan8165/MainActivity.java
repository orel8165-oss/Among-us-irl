package app.zayfan8165;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(PhonePlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        if (savedInstanceState == null) openLink(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        openLink(intent);
    }

    /** Coming back from "Sign in with 8165 Connect", or any other link to the game. */
    private void openLink(Intent intent) {
        Uri link = intent == null ? null : intent.getData();
        if (link != null && "https".equals(link.getScheme()) && "zayfan.pages.dev".equals(link.getHost())) {
            getBridge().getWebView().loadUrl(link.toString());
        }
    }
}
