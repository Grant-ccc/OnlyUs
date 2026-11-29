import { useEffect, useState } from 'react';
import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { isAndroid } from './lan';

const KeyboardState = registerPlugin<{
  addListener(
    event: 'visibilityChanged',
    listener: (state: { visible: boolean }) => void,
  ): Promise<PluginListenerHandle>;
}>('KeyboardState');

export function useKeyboardVisible() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!isAndroid()) return;
    let disposed = false;
    let subscription: PluginListenerHandle | undefined;
    void KeyboardState.addListener('visibilityChanged', (state) => {
      if (!disposed) setVisible(state.visible);
    })
      .then((handle) => {
        if (disposed) void handle.remove();
        else subscription = handle;
      })
      .catch(() => {});
    return () => {
      disposed = true;
      void subscription?.remove();
    };
  }, []);
  return visible;
}
