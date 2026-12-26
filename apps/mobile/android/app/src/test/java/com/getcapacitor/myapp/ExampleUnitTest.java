package com.getcapacitor.myapp;

import static org.junit.Assert.assertEquals;
import app.laifos.vault.widget.LaifosWidgetBridge;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.junit.Test;

public class ExampleUnitTest {
    @Test
    public void widgetBridgeMatchesPlatformContract() {
        assertEquals("LaifosWidgetBridge", LaifosWidgetBridge.class.getAnnotation(CapacitorPlugin.class).name());
    }
}
