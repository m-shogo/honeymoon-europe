# ホテル比較・宿泊費の変更記録

## 2026-12-01

- 旅行誌の1/31出発予定を基準に、ヴェネツィア 2/1〜2/3、ローマ 2/3〜2/5、バルセロナ 2/5〜2/8、パリ 2/8〜2/11を表示。構成は現地10泊。既存の1/31エールフランス検討用JSONにはパリ4泊・2/13日本着の別案がある。予約額と実際のチェックイン日・チェックアウト日は予約確認書で照合する。
- ローマ・バルセロナ・パリの14軒、20プランを登録。ヴェネツィアの1軒は申告に基づき予約済み。既存候補の原票は [旧ホテル候補データ](../data/hotel-candidates.json)。画面の元データは [ホテル・プラン台帳](../data/hotels.json)。
- 金額は提供された1室・2名の全泊見積もり。添付仕様と既存比較表のプランを統合。バルセロナの貼り付け表にある「2泊」の見出しは、添付仕様と1泊単価に合わせて3泊として記録。見積日、空室、宿泊税、取消条件、ツイン確約は提供・確認できた範囲を表示。
- HISの詳細ページの施設名を取得できたページで照合。直接のHTTPチェックではHISなどにアクセス制限があったため、取得済みページの施設名で確認した。バルセロナのコンチネンタルはラ・ランブラの施設を公式サイトから特定し、24時間の軽食・ドリンクを確認。対象施設のHISリンクは未確認。 [コンチネンタル公式](https://www.hotelcontinental.com/hotel-continental-barcelona/free-buffet)
- ヴェネツィアは公式サイトで住所と駅から約200mという案内を確認。ロジャー デ ジュリアは公式の客室別案内でクラシック・ツイン等にバスタブを確認。提供見積もりがどの客室に対応するかは未確認。 [ヴェネツィア公式アクセス](https://www.hotelcontinentalvenice.com/en/contacts-hotel-location-venice/) · [ロジャー デ ジュリア公式客室一覧](https://www.rogerdelluria.com/en/hotel/rooms-and-suites/)
- 写真の再利用条件を確認できた外観は、写真ごとに作者・出典・ライセンスを表示。ヴェネツィア外観の撮影者は Didier Descouens、ル メリディアン外観は Andy Mitchell。WebPに変換。客室や朝食などの写真は掲載元のリンクを案内。 [ヴェネツィア外観写真](https://commons.wikimedia.org/wiki/File:(Venice)_Hotel_Continental_-_facades_seen_from_the_Grand_Canal.jpg) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) · [ル メリディアン外観写真](https://commons.wikimedia.org/wiki/File:Le_Meridien_Hotel,_Barcelona_(2929338073).jpg) · [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/)
- 口コミの数値・総合評価・おすすめ順位は提供資料の参考値。件数が記載されている口コミは件数を表示。重み付き評価は別に算出し、根拠のある重みが半分未満、または評価分野が2つ未満なら表示を保留する。
- 地図はホテルを切り替えて表示し、駅・空港・観光地への経路を開く。比較表の徒歩時間は提供資料の目安。旅行全体の予算には旧1/31案の観光費概算を取り込みできる。宿泊・航空・鉄道・食事について、実際の予約価格や契約条件の確認が必要な分は手入力で管理する。
- 検討内容はブラウザ内に保存し、コピーまたはJSONで共有できる。ホテル選択時に既存の旅行誌の住所カードを更新する。GitHub上には施設情報と提供見積もりを保管し、氏名や予約番号、予約確認書は登録しない。

## 検証

`node --test tests/hotels.test.mjs tests/companion.test.cjs` で登録数・金額・絞り込み・保存復元と既存の旅行ホームを検査。`node scripts/validate-trip.mjs` と `node scripts/validate-duration.mjs` で旧旅程の整合を検査。Chromeのデスクトップ・モバイル表示で比較表、相違点、プラン変更、住所カード、絞り込み、再読込後の合計・メモを確認。

ローカルで確認する場合はリポジトリ直下で `python3 -m http.server 8000` を実行し、[ホテル比較](http://localhost:8000/hotels.html)を開く。
