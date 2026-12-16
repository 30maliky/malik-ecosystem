import { useMemo } from "react";
import {
  ArrowRight,
  Flame,
  Layers,
  List,
  Play,
  Volume2,
  Zap
} from "lucide-react";
import { Badge, Button, Progress, SectionCard } from "@malik/ui";
import type { AppRuntimeContext } from "../../../core/types";
import { ENG_CATEGORIES } from "../data/vocabBank";
import { speakEnglish } from "../speech";
import { getAllWords, getWordMasteryStatus, useEngStore } from "../store";

export function DashboardPage({ ctx }: { ctx: AppRuntimeContext }) {
  const { progress } = useEngStore();
  const words = useMemo(() => getAllWords(progress), [progress]);

  const stats = useMemo(() => {
    const now = Date.now();
    let mastered = 0;
    let learning = 0;
    let due = 0;
    let fresh = 0;

    for (const w of words) {
      const st = getWordMasteryStatus(w.id, progress, now);
      if (st === "mastered") mastered++;
      else if (st === "learning") learning++;
      else if (st === "due") due++;
      else fresh++;
    }

    const activePool = mastered + learning;
    const masteryPct = words.length ? Math.round((mastered / words.length) * 100) : 0;
    const accuracyPct = progress.stats.totalReviews
      ? Math.round((progress.stats.totalCorrect / progress.stats.totalReviews) * 100)
      : 0;
    const dailyPct = Math.min(
      100,
      Math.round((progress.stats.todayReviews / Math.max(1, progress.stats.dailyGoal)) * 100)
    );

    const weakest = words
      .map((w) => ({ word: w, rec: progress.cards[w.id] }))
      .filter((x) => x.rec && (x.rec.wrong > 0 || x.rec.lapses > 0))
      .sort((a, b) => (b.rec?.wrong ?? 0) - (a.rec?.wrong ?? 0))
      .slice(0, 6);

    const byCategory = ENG_CATEGORIES.map((cat) => {
      const catWords = words.filter((w) => w.category === cat);
      const catMastered = catWords.filter(
        (w) => getWordMasteryStatus(w.id, progress, now) === "mastered"
      ).length;
      const catDue = catWords.filter((w) => {
        const s = getWordMasteryStatus(w.id, progress, now);
        return s === "due" || s === "new";
      }).length;
      return {
        category: cat,
        total: catWords.length,
        mastered: catMastered,
        due: catDue,
        pct: catWords.length ? Math.round((catMastered / catWords.length) * 100) : 0
      };
    }).filter((c) => c.total > 0);

    return {
      mastered,
      learning,
      due,
      fresh,
      activePool,
      masteryPct,
      accuracyPct,
      dailyPct,
      weakest,
      byCategory
    };
  }, [words, progress]);

  const ringRadius = 23;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc - (stats.dailyPct / 100) * ringCirc;

  return (
    <div className="eng-page">
      {/* Editorial Hero Strip */}
      <section className="eng-hero" aria-label="İngilizce Stüdyosu durumu">
        <div className="eng-hero-left">
          <div className="eng-ring-wrap" aria-label={`Günlük hedef %${stats.dailyPct}`}>
            <svg width="56" height="56" className="eng-ring-svg">
              <circle cx="28" cy="28" r={ringRadius} strokeWidth="4.5" className="eng-ring-track" />
              <circle
                cx="28"
                cy="28"
                r={ringRadius}
                strokeWidth="4.5"
                strokeDasharray={ringCirc}
                strokeDashoffset={ringOffset}
                className="eng-ring-fill"
              />
            </svg>
            <span className="eng-ring-pct">%{stats.dailyPct}</span>
          </div>
          <div className="eng-hero-copy">
            <h1 className="eng-hero-title">İngilizce Stüdyosu — Kelime & Alıştırma</h1>
            <p className="eng-hero-sub">
              {words.length} aktif kelime · SM-2 aralıklı tekrar · Günlük hedef:{" "}
              {progress.stats.todayReviews}/{progress.stats.dailyGoal} tekrar
            </p>
          </div>
        </div>

        <div className="eng-hero-right">
          <div className="eng-capsule">
            <div className="eng-cap-cell">
              <span className="eng-cap-lbl">Bekleyen</span>
              <span className="eng-cap-val is-accent">{stats.due + stats.fresh}</span>
            </div>
            <div className="eng-cap-cell">
              <span className="eng-cap-lbl">Ustalaşılan</span>
              <span className="eng-cap-val is-ok">
                {stats.mastered}/{words.length}
              </span>
            </div>
            <div className="eng-cap-cell">
              <span className="eng-cap-lbl">Seri</span>
              <span className="eng-cap-val">
                <Flame size={13} className="eng-inline-icon" />
                {progress.stats.streakDays}g
              </span>
            </div>
            <div className="eng-cap-cell">
              <span className="eng-cap-lbl">Doğruluk</span>
              <span className="eng-cap-val">%{stats.accuracyPct}</span>
            </div>
          </div>

          <div className="eng-hero-actions">
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Play size={13} strokeWidth={1.9} />}
              onClick={() => ctx.navigate("flashcards")}
            >
              SM-2 Tekrarına Başla
            </Button>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Zap size={13} strokeWidth={1.9} />}
              onClick={() => ctx.navigate("practice")}
            >
              Alıştırma Yap
            </Button>
          </div>
        </div>
      </section>

      {/* Quick Studio Mode Cards */}
      <div className="eng-mode-grid">
        <button
          type="button"
          className="eng-mode-card"
          onClick={() => ctx.navigate("flashcards")}
        >
          <div className="eng-mode-top">
            <Layers size={18} strokeWidth={1.8} className="eng-mode-icon" />
            <Badge variant="accent">{stats.due + stats.fresh} kart hazır</Badge>
          </div>
          <div className="eng-mode-title">SM-2 Kart Tekrarı</div>
          <p className="eng-mode-desc">
            Zorlandığın kelimeleri daha sık, bildiklerini uzun aralıklarda karşına çıkaran bilimsel tekrar stüdyosu.
          </p>
        </button>

        <button
          type="button"
          className="eng-mode-card"
          onClick={() => ctx.navigate("practice")}
        >
          <div className="eng-mode-top">
            <Zap size={18} strokeWidth={1.8} className="eng-mode-icon" />
            <Badge variant="neutral">4 Aktif Mod</Badge>
          </div>
          <div className="eng-mode-title">Alıştırma Atölyesi</div>
          <p className="eng-mode-desc">
            Çoktan seçmeli, cümlede boşluk doldurma (Cloze), yazarak hatırlama ve hızlı eşleştirme pratikleri.
          </p>
        </button>

        <button
          type="button"
          className="eng-mode-card"
          onClick={() => ctx.navigate("words")}
        >
          <div className="eng-mode-top">
            <List size={18} strokeWidth={1.8} className="eng-mode-icon" />
            <Badge variant="neutral">{words.length} kelime</Badge>
          </div>
          <div className="eng-mode-title">Kelime Bankası & Kişisel Ekleme</div>
          <p className="eng-mode-desc">
            Tüm kelimeleri ara, telaffuzunu dinle ve karşına çıkan yeni İngilizce kelimeleri anında kendi listene ekle.
          </p>
        </button>
      </div>

      {/* Category Mastery Breakdown */}
      <SectionCard
        title="Kategori Bazlı Hakimiyet"
        description="Her kategorideki ustalaşma oranın ve tekrar bekleyen kelimeler"
      >
        <div className="eng-cat-grid">
          {stats.byCategory.map((item) => (
            <div key={item.category} className="eng-cat-row">
              <div className="eng-cat-head">
                <span className="eng-cat-name">{item.category}</span>
                <span className="eng-cat-meta">
                  {item.mastered}/{item.total} ustalaşıldı · {item.due} bekliyor
                </span>
              </div>
              <Progress value={item.pct} size="sm" variant="accent" showValue={false} />
            </div>
          ))}
        </div>
      </SectionCard>

      {/* Weakest / Most Missed Words */}
      {stats.weakest.length > 0 && (
        <SectionCard
          title={`Zayıf Noktalar (${stats.weakest.length})`}
          description="En sık hata yapılan kelimeler — tıklayıp telaffuzunu dinle veya tekrar et"
          action={
            <Button
              size="sm"
              variant="secondary"
              rightIcon={<ArrowRight size={13} />}
              onClick={() => ctx.navigate("flashcards")}
            >
              Tekrar Et
            </Button>
          }
          noPadding
        >
          <div className="eng-hairline-list">
            {stats.weakest.map(({ word, rec }) => (
              <div key={word.id} className="eng-weak-row">
                <div className="eng-weak-left">
                  <button
                    type="button"
                    className="eng-audio-btn"
                    aria-label={`${word.en} telaffuzunu dinle`}
                    onClick={() => speakEnglish(word.en)}
                  >
                    <Volume2 size={14} strokeWidth={1.8} />
                  </button>
                  <div className="eng-weak-copy">
                    <span className="eng-weak-en">
                      {word.en} <span className="eng-ipa">{word.ipa}</span>
                    </span>
                    <span className="eng-weak-tr">{word.tr}</span>
                  </div>
                </div>
                <div className="eng-weak-right">
                  <Badge variant="danger">{rec?.wrong ?? 0} hata</Badge>
                  <Badge variant="neutral">{word.cefr}</Badge>
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      )}
    </div>
  );
}
