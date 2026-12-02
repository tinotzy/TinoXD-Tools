"use client";

import { useEffect } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

const introSelectors = [
  ".tx-header",
  ".tx-hero-copy > *",
  ".tx-hero-aside",
  ".comic-nav",
  ".comic-hero > *",
  ".comic-tabs",
  ".comic-search",
  ".anime-watch-heading",
  ".anime-watch",
  ".reader-top",
  ".anime-now-playing",
];

const revealSelectors = [
  ".tx-section-title",
  ".tx-browser",
  ".tx-tool",
  ".tx-about > *",
  ".comic-section-head",
  ".comic-error",
  ".comic-state",
  ".manga-card",
  ".detail-layout",
  ".detail-info > *",
  ".detail-actions > *",
  ".chapter-list > button",
  ".anime-episode-panel",
  ".anime-player-note",
  ".anime-source-link",
  ".anime-episode-active",
  ".donghua-more",
  ".comic-footer",
  ".donghua-stats > span",
  ".feature-band",
  ".tool-card",
];

export default function ScrollMotion({ children }) {
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);

    const root = document.querySelector("[data-scroll-motion-root]");
    if (!root) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduceMotion.matches) return;

    let frame = 0;
    let disposed = false;
    const introElements = new Set();

    const playIntro = () => {
      introSelectors.forEach((selector) => {
        root.querySelectorAll(selector).forEach((element) => {
          if (element.dataset.gsapIntro === "done") return;
          element.dataset.gsapIntro = "done";
          introElements.add(element);
          gsap.fromTo(
            element,
            { autoAlpha: 0, y: 18 },
            {
              autoAlpha: 1,
              y: 0,
              duration: 0.68,
              ease: "power2.out",
              clearProps: "opacity,visibility,transform",
              delay: Math.min(introElements.size * 0.055, 0.28),
            }
          );
        });
      });
    };

    const reveal = () => {
      if (disposed) return;

      revealSelectors.forEach((selector) => {
        root.querySelectorAll(selector).forEach((element, index) => {
          if (
            element.dataset.gsapReveal === "done" ||
            introElements.has(element)
          ) return;

          element.dataset.gsapReveal = "done";
          gsap.fromTo(
            element,
            { autoAlpha: 0, y: 22 },
            {
              autoAlpha: 1,
              y: 0,
              duration: 0.72,
              delay: Math.min((index % 7) * 0.045, 0.22),
              ease: "power2.out",
              clearProps: "opacity,visibility,transform",
              scrollTrigger: {
                trigger: element,
                start: "top 91%",
                once: true,
              },
            }
          );
        });
      });

      ScrollTrigger.refresh();
    };

    playIntro();
    reveal();

    const observer = new MutationObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        playIntro();
        reveal();
      });
    });

    observer.observe(root, { childList: true, subtree: true });

    const parallaxTarget = root.querySelector(".tx-hero-aside strong");
    const hero = root.querySelector(".tx-hero");
    let parallax;

    if (parallaxTarget && hero) {
      parallax = gsap.to(parallaxTarget, {
        y: -18,
        ease: "none",
        scrollTrigger: {
          trigger: hero,
          start: "top top",
          end: "bottom top",
          scrub: 0.7,
        },
      });
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      parallax?.scrollTrigger?.kill();
      parallax?.kill();
      ScrollTrigger.getAll().forEach((trigger) => {
        if (root.contains(trigger.trigger)) trigger.kill();
      });
      gsap.killTweensOf([...introElements]);
    };
  }, []);

  return <div data-scroll-motion-root>{children}</div>;
}
