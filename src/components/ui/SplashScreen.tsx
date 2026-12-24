import React, { useEffect } from "react";
import { useTranslation } from "../../i18n";

interface SplashScreenProps {
  text?: string;
  fade?: boolean;
  onReady?: () => void;
}

export function SplashScreen({ text, fade = false, onReady }: SplashScreenProps) {
  const { t } = useTranslation();
  const displayText = text ?? t.common.loading;

  useEffect(() => {
    if (!onReady) return;
    let secondFrame = 0;
    const firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(onReady);
    });
    return () => {
      cancelAnimationFrame(firstFrame);
      cancelAnimationFrame(secondFrame);
    };
  }, [onReady]);

  // Keep the initial HTML animation running through React startup.
  React.useLayoutEffect(() => {
    const loader = document.querySelector<HTMLElement>(".boot-loader");
    if (!loader) return;
    loader.style.removeProperty("display");
    const caption = loader.querySelector(".sf-splash-text");
    if (caption) caption.textContent = displayText;
    loader.classList.toggle("sf-splash-fade", fade);
    return () => {
      loader.classList.add("sf-splash-fade");
      loader.style.display = "none";
    };
  }, [displayText, fade]);

  return null;
}
