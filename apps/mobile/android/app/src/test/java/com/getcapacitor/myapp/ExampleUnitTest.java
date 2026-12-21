package com.getcapacitor.myapp;

import static org.junit.Assert.assertEquals;
import app.laifos.vault.widget.LaifosWidgetPlugin;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.junit.Test;

public class ExampleUnitTest {
    @Test
    public void widgetBridgeMatchesPlatformContract() {
        assertEquals("LaifosWidget", LaifosWidgetPlugin.class.getAnnotation(CapacitorPlugin.class).name());
    }
}
