"use client";

import { useEffect, useState } from "react";
import { SkeletonCards, SkeletonRows } from "../components/Skeletons";

const api = (params) => `/api/komiku?${new URLSearchParams(params)}`;
const slugOf = (item) => item?.slug || item?.mangaSlug || item?.detailUrl?.split("/").filter(Boolean).pop() || item?.apiDetailLink?.split("/").filter(Boolean).pop() || item?.originalLink?.split("/").filter(Boolean).pop() || "";
const imageOf = (item) => item?.thumbnail || item?.cover || item?.image || "";
const chapterNumber = (item) => {
  const value = item?.chapter ?? item?.number ?? item?.chapterNumber ?? item?.title?.match(/(?:chapter|ch)\s*([\d.]+)/i)?.[1] ?? item?.name?.match(/([\d.]+)/)?.[1];
  return value == null ? "" : String(value);
};

export default function KomikuPage() {
  const [items, setItems] = useState([]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("latest");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [view, setView] = useState("library");
  const [selected, setSelected] = useState(null);
  const [chapters, setChapters] = useState([]);
  const [chapterData, setChapterData] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { loadCategory("latest"); }, []);

  async function loadCategory(nextCategory = category) {
    setCategory(nextCategory); setLoading(true); setError(""); setView("library"); setQuery("");
    try {
      const response = await fetch(api({ action: nextCategory }));
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Katalog gagal dimuat.");
      let list = Array.isArray(result) ? result : result.data || result.results || result.items || result[nextCategory]?.items || [];
      if (nextCategory === "popular" && !list.length) list = ["manga", "manhwa", "manhua"].flatMap((key) => result?.[key]?.items || []);
      setItems(list);
      if (!list.length) setError("Belum ada komik pada kategori ini. Coba kategori lain.");
    } catch (e) { setItems([]); setError(e.message); }
    finally { setLoading(false); }
  }

