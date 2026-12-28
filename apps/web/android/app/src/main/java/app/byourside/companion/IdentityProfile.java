package app.byourside.companion;

final class IdentityProfile {
    private IdentityProfile() {}

    static boolean invalidates(boolean editingIdentity, boolean independentlyPaired, boolean changed) {
        return changed && (editingIdentity || !independentlyPaired);
    }
}
