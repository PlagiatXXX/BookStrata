// Определения тропов для сайтмапа: жанр → троп → slug'и книг каталога.
// Источник зеркалится в src/data/trope-routes.json (для пререндера) и в
// src/data/topic-content.ts (для фронта): при изменении тропов обновлять
// все три места. Порог страницы тропа — ≥6 книг (как на фронте и в пререндере).

export const MIN_TROPE_BOOKS = 6;

export const TROPE_DEFINITIONS: Record<string, Record<string, string[]>> = {
  romance: {
    "enemies-to-lovers": [
      "na-krylyah-krovi-brayar-boleyn",
      "nepreodolimoe-zhelanie-vlyubitsya-v-svoego-vraga-bridzhitt-naytli",
      "grozovoy-pereval-emily-bronte",
    ],
    "fake-dating": [
      "gipoteza-lyubvi-eli-kheizelvud",
      "zabavnaya-istoriya-emili-genri",
      "lyubov-po-dogovorennosti-loren-asher",
    ],
    "second-chance": ["napominaniya-o-nem-kollin-guver"],
    "slow-burn": [
      "unesennye-vetrom-margaret-mitchell",
      "chuzhestranka-diana-gabaldon",
    ],
    "forbidden-love": [
      "grozovoy-pereval-emily-bronte",
      "roza-v-tsepyah-dzhuli-soto",
    ],
    romantasy: [
      "na-krylyah-krovi-brayar-boleyn",
      "oniksovyy-shtorm-rebekka-yarros",
      "pevchaya-ptitsa-i-kamennoe-serdtse-karissa-brodben",
      "rytsar-i-motylek-reychel-gillig",
      "shit-vorobyev-devni-perri",
      "alhimizirovannye-senlinyu",
    ],
    "through-ages": [
      "unesennye-vetrom-margaret-mitchell",
      "chuzhestranka-diana-gabaldon",
      "sem-muzhej-evelin-hyugo-taylor-jenkins-reid",
    ],
    regency: [
      "gercog-i-ya-julia-quinn",
      "vikont-kotoryj-menya-lyubil-julia-quinn",
      "dyavol-zimoy-lisa-kleypas",
      "povelitel-negodyaev-loretta-chase",
    ],
  },
  fantasy: {
    dragons: [
      "chetvertoe-krylo-rebekka-yarros",
      "zheleznoe-plamya-rebekka-yarros",
      "oniksovyy-shtorm-rebekka-yarros",
      "ballada-o-padayushchih-drakonah-sara-parker",
      "avantyuristka-v-akademii-drakonov-aleks-najt",
      "shit-vorobyev-devni-perri",
    ],
    romantasy: [
      "korolevstvo-shipov-i-roz-sara-maas",
      "korolevstvo-gneva-i-tumana-sara-maas",
      "korolevstvo-krylev-i-ruin-sara-maas",
      "alhimizirovannye-senlinyu",
      "sera-kelli-hart",
      "rtut-kalli-hart",
    ],
    "time-travel": [
      "zhena-puteshestvennika-vo-vremeni-odri-niffenegger",
      "vremya-i-snova-vremya-ben-elton",
      "patrul-vremeni-pol-anderson",
      "rubinovaya-kniga-kerstin-gir",
      "poka-ne-ostyl-kofe-tosikadzu-kavaguti",
      "chuzhestranka-diana-gabaldon",
    ],
    "epic-cycles": [
      "rozhdennyj-tumanom-poslednyaya-imperiya-brendon-sanderson",
      "volya-mnogih-dzheyms-aylington",
      "sudba-gneva-i-plameni-k-a-taker",
      "chuzhestranka-diana-gabaldon",
    ],
    cozy: [
      "dom-v-lazurnom-more-ti-dzhey-klun",
      "poka-ne-ostyl-kofe-tosikadzu-kavaguti",
      "czirczya-madlen-miller",
      "piranezi-syuzanna-klark",
    ],
    "dark-academia": [
      "katabasis-rebekka-kuang",
      "alhimizirovannye-senlinyu",
      "avantyuristka-v-akademii-drakonov-aleks-najt",
      "chetvertoe-krylo-rebekka-yarros",
    ],
  },
  thriller: {
    "classic-detective": [
      "desyat-negrityat-agata-kristi",
      "smert-na-nile-agata-kristi",
      "ubiystvo-rodzhera-ekroyda-agata-kristi",
      "ubiystvo-v-vostochnom-ekspresse-agata-kristi",
      "etyud-v-bagrovyh-tonah-artur-konan-doyl",
      "sobaka-baskerviley-artur-konan-doyl",
      "vechnyy-son-reymond-chandler",
    ],
    psychological: [
      "bezmolvnyj-pacient-aleks-mihaelides",
      "gornichnaya-frida-makfadden",
      "sekret-gornichnoy-frida-makfadden",
      "nezvanaya-gostya-frida-makfadden",
      "eto-ne-ona-mari-kubika",
      "ego-eyo-alis-finn",
    ],
    "series-detectives": [
      "zov-kukushki-robert-gelbreyt",
      "shelkopryad-robert-gelbreyt",
      "na-sluzhbe-zla-robert-gelbreyt",
      "ayronvud-maykl-konnelli",
      "kross-i-sempson-dzheyms-patterson-brian-sitts",
      "mest-zhertvy-dzhon-sendford",
    ],
    "locked-room": [
      "desyat-negrityat-agata-kristi",
      "ubiystvo-v-vostochnom-ekspresse-agata-kristi",
      "smert-na-nile-agata-kristi",
      "zagadochnoe-proisshestvie-v-staylze-agata-kristi",
      "gornichnaya-frida-makfadden",
    ],
    "domestic-secrets": [
      "gornichnaya-frida-makfadden",
      "ego-eyo-alis-finn",
      "eto-ne-ona-mari-kubika",
      "nezvanaya-gostya-frida-makfadden",
      "slomlennaya-zhenshhina-kollin-guver",
    ],
  },
};
