package app.byourside.companion;

import static org.junit.Assert.*;
import org.junit.Test;

public class IdentityProfileTest {
    @Test public void legacyChangesAndForgetRespectIndependentPairing() {
        assertFalse(IdentityProfile.invalidates(false, true, true));
        assertTrue(IdentityProfile.invalidates(false, false, true));
        assertFalse(IdentityProfile.invalidates(false, false, false));
    }

    @Test public void switchingIdentityClearsPreviousCredentials() {
        assertTrue(IdentityProfile.invalidates(true, false, true));
        assertTrue(IdentityProfile.invalidates(true, true, true));
        assertFalse(IdentityProfile.invalidates(true, true, false));
    }
}
