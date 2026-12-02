"use client";

import { useEffect } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

const selectors = [
  ".tx-hero-copy > *",
  ".tx-hero-aside",
  ".tx-section-title",
  ".tx-browser",
  ".tx-tool",
  ".tx-about > *",
  ".comic-hero > *",
  ".comic-tabs",
  ".comic-search",
  ".comic-section-head",
  ".manga-card",
  ".detail-layout",
  ".chapter-list > button",
  ".anime-watch-heading",
  ".anime-watch",
  ".anime-episode-panel",
  ".reader-top",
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

    const reveal = () => {
      if (disposed) return;

      selectors.forEach((selector) => {
        root.querySelectorAll(selector).forEach((element, index) => {
          if (element.dataset.gsapReveal === "done") return;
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

    reveal();

    const observer = new MutationObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(reveal);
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
    };
  }, []);

  return <div data-scroll-motion-root>{children}</div>;
}
