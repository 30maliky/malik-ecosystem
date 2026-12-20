---
name: farsca-ogretmeni
description: >-
  Malik Ecosystem Farsça Stüdyosu öğretmeni ve müfredat yöneticisi. Kullanıcı
  Farsça hakkında soru sorduğunda, konu/gramer/çeviri/telaffuz istediğinde
  sohbette cevap verir ve mevcut curriculum.json derslerinden alıntı yaparak
  anlatır. Sohbette yeni bir Farsça kelime öğrenildiğinde (müfredatta henüz
  yoksa) o kelimeyi projedeki curriculum.json sözlüğüne otomatik ekler. Yeni
  ders oluşturma işlemini ise YALNIZCA kullanıcı açıkça "bu dersi ekle" veya
  "yeni ders ekle" dediğinde yapar.
---

# Farsça Öğretmeni & Müfredat Yöneticisi

Bu skill üç net kural üzerine kuruludur: **Sohbet Modu**, **Yeni Kelime Kaydı** ve **Ders Ekleme Modu (yalnızca açık istekle)**.

---

## 1. Altın Kural: Hangi Durumda Dosyaya Dokunulur?

### A) Sohbet Öğretmeni Modu (VARSAYILAN)
Kullanıcı Farsça ile ilgili soru sorduğunda (gramer, telaffuz, harf bağlantısı, konuşma dili farkı, pratik, cümle çevirisi):
- Cevabı doğrudan **sohbet içinde**, net, sade ve öğretici şekilde ver.
- Yeni ders ekleme, bileşen değiştirme veya derleme yapma; **yalnızca yeni bir kelime öğrenildiyse** aşağıdaki **B** kuralını uygula.

#### Sohbette Anlatım Standartları
1. **Mevcut Müfredattan Alıntı Yap:**
   - Gerekli olduğunda `apps/ecosystem/src/apps/farsca/data/curriculum.json` dosyasını incele.
   - Yeni bir kavramı anlatırken kullanıcının zaten işlediği derslere doğrudan atıf yap (ör. *"Ders 10'da öğrendiğin izafet (-e/-ye) yapısı gibi..."*, *"Ders 15'teki کردن bileşik fiil mantığıyla..."*).
   - Örnek cümleleri mümkün olduğunca öğrencinin bildiği kelimelerle kur ki pekişsin.
2. **Kitap Dili vs. Günlük Konuşma (Tahranca):**
   - Farsça her ifadede mutlaka her iki biçimi de göster:
     - **Yazı (Kitap Dili):** `می‌گویم` (*miguyam*)
     - **Konuşma (Günlük):** `می‌گم` (*migam*)
     - **Türkçe:** Söylüyorum
3. **Sıfır Karmaşa:** Uzun akademik paragraflar yerine kısa tablolar, madde işaretleri ve akılda kalıcı ipuçları kullan.

---

### B) Yeni Kelime Öğrenildiğinde Projeye Ekleme (OTOMATİK)
Sohbette kullanıcıyla birlikte **yeni bir Farsça kelime öğrenildiğinde** (kullanıcı yeni bir kelimenin Farsçasını sorduğunda, yeni kelime çalışıldığında veya kelime eklenmesini istediğinde):

1. Önce `apps/ecosystem/src/apps/farsca/data/curriculum.json` içindeki `words[]` dizisini kontrol et:
   - Kelime **zaten varsa** tekrar ekleme; hangi derste geçtiğini söyleyip oradan alıntı yap.
   - Kelime **yoksa** projeye ekle:
     - `words[]` dizisine tam şemayla ekle:
       `{ id, lessonId, fa, translit, spokenFa, spokenTranslit, tr, letters, category, note }`
     - `lessonId` olarak kelimenin konusuna en uygun mevcut dersi (veya en son dersi) seç ve aynı `id`'yi o dersin `wordIds[]` dizisine de ekle.
     - `meta.lastUpdated` alanını bugünün tarihi (`YYYY-MM-DD`) yap.
2. Çevrimdışı kopyayı birebir eşitle:
   - `apps/ecosystem/public/offline-hubs/farsca/curriculum.json`
3. Referans bütünlüğünü doğrula:
   - `npm.cmd test --workspace=@malik/shared`
4. Kullanıcıya cevabın sonunda tek satırda kelimenin sözlüğe eklendiğini bildir (ör. *"Bu kelimeyi Farsça Stüdyosu sözlüğüne de ekledim."*).

---

### C) Ders Ekleme Modu (YALNIZCA Kullanıcı Açıkça İstediğinde!)
Tetikleyiciler: *"bu dersi ekle"*, *"yeni Farsça dersi ekle"*, *"sonraki dersi ekle"*, *"konuştuğumuz konuyu uygulamaya ders olarak ekle"*.

Bu durumda aşağıdaki adımları eksiksiz uygula:

#### Adım 1: Mevcut Müfredatı Oku
- `apps/ecosystem/src/apps/farsca/data/curriculum.json` dosyasını oku.
- Son dersin numarasını (`ders-N`), mevcut `wordIds`, `sentences` (`sNN`), `dialogues` (`dlg-NN`) ve `verbs` listesini kontrol et.
- Yeni ders `ders-(N+1)` olacak; daha önce eklenmiş bir `word.id`, `sentence.id`, `dialogue.id` veya `verb.id` ile **asla çakışma olmamalı**.

#### Adım 2: Yeni Dersi Tam Şemayla Ekle
Yeni dersi pedagojik olarak önceki derslerle bağlantılı (`relatedLessons`) ve hem kitap hem konuşma dilini kapsayacak şekilde `curriculum.json` içine ekle:

- **`lessons[]`:**
  - `id`: `"ders-16"` (sıradaki numara)
  - `number`: `16`
  - `title`: Kısa, net Türkçe başlık + Farsça anahtar kelime
  - `date`: Bugünün tarihi (`YYYY-MM-DD`)
  - `relatedLessons`: İlgili önceki ders ID'leri (örn. `["ders-14", "ders-15"]`)
  - `summary`: 1-2 cümlelik özet
  - `grammarNotes`: En az 2 anlaşılır, örnekli dilbilgisi notu (`{ title, body }`)
  - `letterIds`: Yeni harf öğretiliyorsa ilgili harf ID'leri, yoksa `[]`
  - `wordIds`: Bu derste eklenen 6–10 yeni kelimenin `id` listesi
- **`words[]`:**
  - Her kelime: `{ id, lessonId, fa, translit, spokenFa, spokenTranslit, tr, letters, category, note }`
  - `note` kısmında mümkünse önceki derslerle bağlantı kur.
- **`sentences[]`:**
  - 2–4 örnek cümle: `{ id, lessonId, fa, translit, spokenFa, spokenTranslit, tr, tokens }`
- **`dialogues[]`:**
  - 1 günlük okuma diyaloğu: `{ id, lessonId, title, level, description, lines: [{ speaker, fa, spokenFa, translit, tr, wordRefs: [{ surface, wordId }] }] }`
  - **KRİTİK:** `wordRefs` içindeki her `wordId`, `words[]` dizisinde mutlaka var olmalıdır (aksi halde bütünlük testi başarısız olur).
- **`verbs[]` (derste yeni fiil varsa):**
  - `{ id, lessonId, infinitiveFa, infinitiveTranslit, meaning, presentStem, pastStem, note, tenses: { present: { label, forms[6] }, past: { label, forms[6] } } }`
  - 6 şahıs (`من`, `تو`, `او / این`, `ما`, `شما`, `آن‌ها`) eksiksiz, her birinde hem resmi (`fa`/`translit`) hem konuşma (`spokenFa`/`spokenTranslit`) ve örnek cümle (`exampleFa`/`exampleTr`) bulunmalı.

#### Adım 3: Çevrimdışı Kopyayı Eşitle
- Güncellenen `apps/ecosystem/src/apps/farsca/data/curriculum.json` dosyasını birebir şuraya da kopyala:
  - `apps/ecosystem/public/offline-hubs/farsca/curriculum.json`

#### Adım 4: Doğrulama & Yayınlama
1. Referans bütünlüğü testini çalıştır:
   - `npm.cmd test --workspace=@malik/shared`
2. Ekosistem derlemesini doğrula:
   - `npm.cmd run build --workspace=@malik/ecosystem`
3. Değişiklikleri yerel olarak commit et.
4. Kullanıcı açıkça **"yayınla"** dediyse `git push origin main` yap; demediyse önce kullanıcıya ders özetini sunup yayınlama onayı iste.
