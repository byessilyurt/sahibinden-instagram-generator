const STORE_URL = 'https://chromewebstore.google.com/detail/hkemdnmobiidpncphhgngafamkpcmhge';

export default function Home() {
  return (
    <main>
      <h1>Sahibinden Instagram Oluşturucu</h1>
      <p className="lead">
        sahibinden.com ilanınızdan tek tıkla Instagram postu ve story videosu hazırlayan Chrome eklentisi.
      </p>
      <a className="button" href={STORE_URL}>Chrome&apos;a ekle</a>

      <ul className="features">
        <li><strong>Hazır şablonlar</strong>Post için 3, story için 3 şablon. Tek tıkla değiştirin.</li>
        <li><strong>Temalar</strong>Hazır renk temaları ya da ofisinizin kendi rengi.</li>
        <li><strong>Canlı önizleme</strong>Fotoğrafları seçin, sıralayın, indirmeden önce görün.</li>
        <li><strong>Tamamen yerel</strong>Her şey tarayıcınızda oluşturulur. Hiçbir veri sunucuya gitmez.</li>
      </ul>

      <h2>Nasıl kullanılır?</h2>
      <p>
        sahibinden.com&apos;da bir ilan sayfası açın, eklenti simgesine tıklayın, şablon ve temayı seçin,
        ardından post (JPG, 1080×1350) ya da story (MP4, 1080×1920) dosyasını indirin.
      </p>

      <footer>
        <a href="/privacy">Gizlilik politikası / Privacy policy</a>
      </footer>
    </main>
  );
}
