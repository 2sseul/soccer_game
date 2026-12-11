"""국적(Transfermarkt 영문 표기) → (한국어 이름, 국기)."""
NATIONS = {
    "Brazil": ("브라질", "🇧🇷"), "Spain": ("스페인", "🇪🇸"), "Italy": ("이탈리아", "🇮🇹"), "France": ("프랑스", "🇫🇷"),
    "England": ("잉글랜드", "🏴󠁧󠁢󠁥󠁮󠁧󠁿"), "Argentina": ("아르헨티나", "🇦🇷"), "Ukraine": ("우크라이나", "🇺🇦"),
    "Russia": ("러시아", "🇷🇺"), "Netherlands": ("네덜란드", "🇳🇱"), "Germany": ("독일", "🇩🇪"), "Turkey": ("튀르키예", "🇹🇷"),
    "Türkiye": ("튀르키예", "🇹🇷"), "Greece": ("그리스", "🇬🇷"), "Portugal": ("포르투갈", "🇵🇹"), "Belgium": ("벨기에", "🇧🇪"),
    "Denmark": ("덴마크", "🇩🇰"), "Scotland": ("스코틀랜드", "🏴󠁧󠁢󠁳󠁣󠁴󠁿"), "Colombia": ("콜롬비아", "🇨🇴"), "Serbia": ("세르비아", "🇷🇸"),
    "Japan": ("일본", "🇯🇵"), "Sweden": ("스웨덴", "🇸🇪"), "Poland": ("폴란드", "🇵🇱"), "Croatia": ("크로아티아", "🇭🇷"),
    "Czech Republic": ("체코", "🇨🇿"), "United States": ("미국", "🇺🇸"), "Mexico": ("멕시코", "🇲🇽"), "Romania": ("루마니아", "🇷🇴"),
    "Korea, South": ("대한민국", "🇰🇷"), "Norway": ("노르웨이", "🇳🇴"), "Saudi Arabia": ("사우디아라비아", "🇸🇦"),
    "Nigeria": ("나이지리아", "🇳🇬"), "Australia": ("호주", "🇦🇺"), "Austria": ("오스트리아", "🇦🇹"), "Switzerland": ("스위스", "🇨🇭"),
    "Senegal": ("세네갈", "🇸🇳"), "Ghana": ("가나", "🇬🇭"), "Morocco": ("모로코", "🇲🇦"), "Uruguay": ("우루과이", "🇺🇾"),
    "Cote d'Ivoire": ("코트디부아르", "🇨🇮"), "Ireland": ("아일랜드", "🇮🇪"), "Cameroon": ("카메룬", "🇨🇲"),
    "Bosnia-Herzegovina": ("보스니아 헤르체고비나", "🇧🇦"), "Algeria": ("알제리", "🇩🇿"), "Slovakia": ("슬로바키아", "🇸🇰"),
    "Slovenia": ("슬로베니아", "🇸🇮"), "Albania": ("알바니아", "🇦🇱"), "Mali": ("말리", "🇲🇱"), "DR Congo": ("콩고민주공화국", "🇨🇩"),
    "Wales": ("웨일스", "🏴󠁧󠁢󠁷󠁬󠁳󠁿"), "Paraguay": ("파라과이", "🇵🇾"), "Tunisia": ("튀니지", "🇹🇳"), "Israel": ("이스라엘", "🇮🇱"),
    "Georgia": ("조지아", "🇬🇪"), "Chile": ("칠레", "🇨🇱"), "Hungary": ("헝가리", "🇭🇺"), "Venezuela": ("베네수엘라", "🇻🇪"),
    "Canada": ("캐나다", "🇨🇦"), "Kosovo": ("코소보", "🇽🇰"), "Cape Verde": ("카보베르데", "🇨🇻"), "South Africa": ("남아프리카공화국", "🇿🇦"),
    "Northern Ireland": ("북아일랜드", "🇬🇧"), "Montenegro": ("몬테네그로", "🇲🇪"), "Guinea": ("기니", "🇬🇳"), "Iceland": ("아이슬란드", "🇮🇸"),
    "Finland": ("핀란드", "🇫🇮"), "Belarus": ("벨라루스", "🇧🇾"), "Bulgaria": ("불가리아", "🇧🇬"), "New Zealand": ("뉴질랜드", "🇳🇿"),
    "North Macedonia": ("북마케도니아", "🇲🇰"), "Ecuador": ("에콰도르", "🇪🇨"), "Jamaica": ("자메이카", "🇯🇲"), "Egypt": ("이집트", "🇪🇬"),
    "Peru": ("페루", "🇵🇪"), "The Gambia": ("감비아", "🇬🇲"), "Armenia": ("아르메니아", "🇦🇲"), "Angola": ("앙골라", "🇦🇴"),
    "Guinea-Bissau": ("기니비사우", "🇬🇼"), "Costa Rica": ("코스타리카", "🇨🇷"), "Curacao": ("퀴라소", "🇨🇼"), "Lithuania": ("리투아니아", "🇱🇹"),
    "Burkina Faso": ("부르키나파소", "🇧🇫"), "Moldova": ("몰도바", "🇲🇩"), "Uganda": ("우간다", "🇺🇬"), "Comoros": ("코모로", "🇰🇲"),
    "Honduras": ("온두라스", "🇭🇳"), "Panama": ("파나마", "🇵🇦"), "Iran": ("이란", "🇮🇷"), "Iraq": ("이라크", "🇮🇶"),
    "Suriname": ("수리남", "🇸🇷"), "Bolivia": ("볼리비아", "🇧🇴"), "Azerbaijan": ("아제르바이잔", "🇦🇿"), "Haiti": ("아이티", "🇭🇹"),
    "Cyprus": ("키프로스", "🇨🇾"), "Thailand": ("태국", "🇹🇭"), "Congo": ("콩고", "🇨🇬"), "Uzbekistan": ("우즈베키스탄", "🇺🇿"),
    "China": ("중국", "🇨🇳"), "Kazakhstan": ("카자흐스탄", "🇰🇿"), "Libya": ("리비아", "🇱🇾"), "Qatar": ("카타르", "🇶🇦"),
    "El Salvador": ("엘살바도르", "🇸🇻"), "Latvia": ("라트비아", "🇱🇻"), "Estonia": ("에스토니아", "🇪🇪"), "Chinese Taipei": ("대만", "🇹🇼"),
    "India": ("인도", "🇮🇳"), "Ethiopia": ("에티오피아", "🇪🇹"), "Oman": ("오만", "🇴🇲"), "United Arab Emirates": ("아랍에미리트", "🇦🇪"),
    "Vietnam": ("베트남", "🇻🇳"), "Dominican Republic": ("도미니카공화국", "🇩🇴"), "Jordan": ("요르단", "🇯🇴"), "Togo": ("토고", "🇹🇬"),
    "Faroe Islands": ("페로 제도", "🇫🇴"), "Philippines": ("필리핀", "🇵🇭"), "Luxembourg": ("룩셈부르크", "🇱🇺"), "Malaysia": ("말레이시아", "🇲🇾"),
    "Lebanon": ("레바논", "🇱🇧"), "Malta": ("몰타", "🇲🇹"), "Indonesia": ("인도네시아", "🇮🇩"), "Gabon": ("가봉", "🇬🇦"),
    "Sierra Leone": ("시에라리온", "🇸🇱"), "Benin": ("베냉", "🇧🇯"), "Zimbabwe": ("짐바브웨", "🇿🇼"), "Liberia": ("라이베리아", "🇱🇷"),
    "Kenya": ("케냐", "🇰🇪"), "Zambia": ("잠비아", "🇿🇲"), "Mozambique": ("모잠비크", "🇲🇿"), "Burundi": ("부룬디", "🇧🇮"),
    "Equatorial Guinea": ("적도 기니", "🇬🇶"), "Madagascar": ("마다가스카르", "🇲🇬"), "Syria": ("시리아", "🇸🇾"),
    "Trinidad and Tobago": ("트리니다드 토바고", "🇹🇹"), "Central African Republic": ("중앙아프리카공화국", "🇨🇫"),
    "Mauritania": ("모리타니", "🇲🇷"), "Guatemala": ("과테말라", "🇬🇹"), "Nicaragua": ("니카라과", "🇳🇮"), "Singapore": ("싱가포르", "🇸🇬"),
    "Hongkong": ("홍콩", "🇭🇰"), "Kyrgyzstan": ("키르기스스탄", "🇰🇬"), "Tajikistan": ("타지키스탄", "🇹🇯"), "Puerto Rico": ("푸에르토리코", "🇵🇷"),
    "Guadeloupe": ("과들루프", "🇬🇵"), "Martinique": ("마르티니크", "🇲🇶"), "Belize": ("벨리즈", "🇧🇿"), "Andorra": ("안도라", "🇦🇩"),
    "Gibraltar": ("지브롤터", "🇬🇮"), "San Marino": ("산마리노", "🇸🇲"), "Niger": ("니제르", "🇳🇪"),
}
# 같은 나라의 다른 표기 → 하나로 합침
ALIASES = {"Turkey": "Türkiye"}

# 대륙 연맹 (서버4 월드컵 대륙별 쿼터·조 편성용)
_C = {
    "UEFA": "Spain Italy France England Ukraine Russia Netherlands Germany Turkey Türkiye Greece Portugal Belgium Denmark Scotland "
            "Serbia Sweden Poland Croatia|Czech Republic|Romania Norway Austria Switzerland Ireland|Bosnia-Herzegovina|Slovakia Slovenia "
            "Albania Wales Israel Georgia Hungary Kosovo|Northern Ireland|Montenegro Iceland Finland Belarus Bulgaria|North Macedonia|"
            "Armenia Lithuania Moldova Azerbaijan Cyprus Kazakhstan Latvia Estonia|Faroe Islands|Luxembourg Malta Gibraltar Andorra|San Marino",
    "CAF": "Nigeria Senegal Ghana Morocco|Cote d'Ivoire|Cameroon Algeria Mali|DR Congo|Tunisia|Cape Verde|South Africa|Guinea Egypt|"
           "The Gambia|Angola Guinea-Bissau|Burkina Faso|Uganda Comoros Congo Libya Ethiopia Togo Gabon|Sierra Leone|Benin Zimbabwe Liberia "
           "Kenya Zambia Mozambique Burundi|Equatorial Guinea|Madagascar|Central African Republic|Mauritania Niger",
    "AFC": "Japan|Korea, South|Saudi Arabia|Australia Iran Iraq Thailand Uzbekistan China Qatar|Chinese Taipei|India Oman|United Arab Emirates|"
           "Vietnam Jordan Philippines Malaysia Lebanon Indonesia Syria Singapore Hongkong Kyrgyzstan Tajikistan",
    "CONMEBOL": "Brazil Argentina Colombia Uruguay Paraguay Chile Venezuela Ecuador Peru Bolivia",
    "CONCACAF": "United States|Mexico Canada|Costa Rica|Jamaica Honduras Panama Suriname Haiti Curacao|El Salvador|"
                "Dominican Republic|Guatemala Nicaragua|Puerto Rico|Guadeloupe Martinique Belize|Trinidad and Tobago",
    "OFC": "New Zealand",
}
CONFED = {}
for _conf, _s in _C.items():
    for _chunk in _s.split("|"):
        # "|" 로 감싼 건 띄어쓰기 있는 이름 하나, 나머지는 공백으로 나눔
        names = [_chunk] if (" " in _chunk.strip() and _chunk == _chunk.strip() and _chunk in NATIONS) else _chunk.split()
        for _n in names:
            CONFED[_n] = _conf

# FIFA 회원국 중 위 목록에 없던 나라 (연맹별)
_MORE = {
    "UEFA": {"Liechtenstein": ("리히텐슈타인", "🇱🇮")},
    "AFC": {
        "Afghanistan": ("아프가니스탄", "🇦🇫"), "Bahrain": ("바레인", "🇧🇭"), "Bangladesh": ("방글라데시", "🇧🇩"),
        "Bhutan": ("부탄", "🇧🇹"), "Brunei Darussalam": ("브루나이", "🇧🇳"), "Cambodia": ("캄보디아", "🇰🇭"), "Guam": ("괌", "🇬🇺"),
        "Korea, North": ("북한", "🇰🇵"), "Kuwait": ("쿠웨이트", "🇰🇼"), "Laos": ("라오스", "🇱🇦"), "Macao": ("마카오", "🇲🇴"),
        "Maldives": ("몰디브", "🇲🇻"), "Mongolia": ("몽골", "🇲🇳"), "Myanmar": ("미얀마", "🇲🇲"), "Nepal": ("네팔", "🇳🇵"),
        "Pakistan": ("파키스탄", "🇵🇰"), "Palestine": ("팔레스타인", "🇵🇸"), "Sri Lanka": ("스리랑카", "🇱🇰"),
        "Timor-Leste": ("동티모르", "🇹🇱"), "Turkmenistan": ("투르크메니스탄", "🇹🇲"), "Yemen": ("예멘", "🇾🇪"),
    },
    "CAF": {
        "Botswana": ("보츠와나", "🇧🇼"), "Chad": ("차드", "🇹🇩"), "Djibouti": ("지부티", "🇩🇯"), "Eritrea": ("에리트레아", "🇪🇷"),
        "Eswatini": ("에스와티니", "🇸🇿"), "Lesotho": ("레소토", "🇱🇸"), "Malawi": ("말라위", "🇲🇼"), "Mauritius": ("모리셔스", "🇲🇺"),
        "Namibia": ("나미비아", "🇳🇦"), "Rwanda": ("르완다", "🇷🇼"), "Sao Tome and Principe": ("상투메 프린시페", "🇸🇹"),
        "Seychelles": ("세이셸", "🇸🇨"), "Somalia": ("소말리아", "🇸🇴"), "Southern Sudan": ("남수단", "🇸🇸"), "Sudan": ("수단", "🇸🇩"),
        "Tanzania": ("탄자니아", "🇹🇿"),
    },
    "CONCACAF": {
        "Anguilla": ("앵귈라", "🇦🇮"), "Antigua and Barbuda": ("앤티가 바부다", "🇦🇬"), "Aruba": ("아루바", "🇦🇼"), "Bahamas": ("바하마", "🇧🇸"),
        "Barbados": ("바베이도스", "🇧🇧"), "Bermuda": ("버뮤다", "🇧🇲"), "British Virgin Islands": ("영국령 버진아일랜드", "🇻🇬"),
        "Cayman Islands": ("케이맨 제도", "🇰🇾"), "Cuba": ("쿠바", "🇨🇺"), "Dominica": ("도미니카 연방", "🇩🇲"), "Grenada": ("그레나다", "🇬🇩"),
        "Guyana": ("가이아나", "🇬🇾"), "Montserrat": ("몬트세랫", "🇲🇸"), "St. Kitts & Nevis": ("세인트키츠 네비스", "🇰🇳"),
        "St. Lucia": ("세인트루시아", "🇱🇨"), "St. Vincent & Grenadinen": ("세인트빈센트 그레나딘", "🇻🇨"),
        "Turks and Caicos Islands": ("터크스 케이커스 제도", "🇹🇨"), "US Virgin Islands": ("미국령 버진아일랜드", "🇻🇮"),
    },
    "OFC": {
        "American Samoa": ("아메리칸사모아", "🇦🇸"), "Cook Islands": ("쿡 제도", "🇨🇰"), "Fiji": ("피지", "🇫🇯"),
        "New Caledonia": ("뉴칼레도니아", "🇳🇨"), "Papua New Guinea": ("파푸아뉴기니", "🇵🇬"), "Samoa": ("사모아", "🇼🇸"),
        "Solomon Islands": ("솔로몬 제도", "🇸🇧"), "Tahiti": ("타히티", "🇵🇫"), "Tonga": ("통가", "🇹🇴"), "Vanuatu": ("바누아투", "🇻🇺"),
    },
}
for _conf, _d in _MORE.items():
    for _n, _v in _d.items():
        NATIONS[_n] = _v
        CONFED[_n] = _conf
ALIASES["Neukaledonien"] = "New Caledonia"

# 클럽이 속한 나라(위키데이터 영어 이름) → 한글·국기. NATIONS 와 이름이 다른 것만
LANDS = {
    "South Korea": NATIONS["Korea, South"], "North Korea": NATIONS["Korea, North"], "Turkey": NATIONS["Türkiye"], "Turkiye": NATIONS["Türkiye"],
    "People's Republic of China": NATIONS["China"], "Republic of Ireland": NATIONS["Ireland"], "Ivory Coast": NATIONS["Cote d'Ivoire"],
    "Bosnia and Herzegovina": NATIONS["Bosnia-Herzegovina"], "Hong Kong": NATIONS["Hongkong"], "Macau": NATIONS["Macao"],
    "Taiwan": NATIONS["Chinese Taipei"], "Curaçao": NATIONS["Curacao"], "State of Palestine": NATIONS["Palestine"],
    "Kingdom of the Netherlands": NATIONS["Netherlands"], "Czechia": NATIONS["Czech Republic"], "Kingdom of Denmark": NATIONS["Denmark"],
    "Democratic Republic of the Congo": NATIONS["DR Congo"], "Republic of the Congo": NATIONS["Congo"], "South Sudan": NATIONS["Southern Sudan"],
    "Brunei": NATIONS["Brunei Darussalam"], "São Tomé and Príncipe": NATIONS["Sao Tome and Principe"], "East Timor": NATIONS["Timor-Leste"],
    "Gambia": NATIONS["The Gambia"], "Cabo Verde": NATIONS["Cape Verde"], "Saint Lucia": NATIONS["St. Lucia"],
    "Saint Kitts and Nevis": NATIONS["St. Kitts & Nevis"], "Saint Vincent and the Grenadines": NATIONS["St. Vincent & Grenadinen"],
    "The Bahamas": NATIONS["Bahamas"], "United States Virgin Islands": NATIONS["US Virgin Islands"], "United States of America": NATIONS["United States"],
    "Swaziland": NATIONS["Eswatini"], "French Polynesia": NATIONS["Tahiti"], "Monaco": ("프랑스", "🇫🇷"),
    "Soviet Union": ("소련", ""), "Yugoslavia": ("유고슬라비아", ""), "Socialist Federal Republic of Yugoslavia": ("유고슬라비아", ""),
    "German Democratic Republic": ("동독", ""), "East Germany": ("동독", ""), "Czechoslovakia": ("체코슬로바키아", ""),
    "West Germany": NATIONS["Germany"], "Nazi Germany": NATIONS["Germany"], "German Reich": NATIONS["Germany"], "French Algeria": NATIONS["Algeria"],
    "Réunion": ("레위니옹", "🇷🇪"), "French Guiana": ("프랑스령 기아나", "🇬🇫"), "Northern Cyprus": ("북키프로스", ""), "Zanzibar": NATIONS["Tanzania"],
    "Jersey": ("저지섬", "🇯🇪"), "Guernsey": ("건지섬", "🇬🇬"), "Isle of Man": ("맨섬", "🇮🇲"), "Kiribati": ("키리바시", "🇰🇮"),
}

# 역대 월드컵 본선(1930~2026)에 한 번이라도 나간 나라 (서버4에 나오는 나라)
#   전신 포함: 소련→러시아, 체코슬로바키아→체코·슬로바키아, 유고슬라비아→세르비아, 자이르→콩고민주공화국, 네덜란드령 동인도→인도네시아
WORLD_CUP = {
    "Austria", "Belgium", "Bosnia-Herzegovina", "Bulgaria", "Croatia", "Czech Republic", "Denmark", "England", "France", "Germany", "Greece",
    "Hungary", "Iceland", "Ireland", "Israel", "Italy", "Netherlands", "Northern Ireland", "Norway", "Poland", "Portugal", "Romania", "Russia",
    "Scotland", "Serbia", "Slovakia", "Slovenia", "Spain", "Sweden", "Switzerland", "Türkiye", "Ukraine", "Wales",
    "Argentina", "Bolivia", "Brazil", "Chile", "Colombia", "Ecuador", "Paraguay", "Peru", "Uruguay",
    "Canada", "Costa Rica", "Cuba", "Curacao", "El Salvador", "Haiti", "Honduras", "Jamaica", "Mexico", "Panama", "Trinidad and Tobago",
    "United States",
    "Algeria", "Angola", "Cameroon", "Cape Verde", "Cote d'Ivoire", "DR Congo", "Egypt", "Ghana", "Morocco", "Nigeria", "Senegal",
    "South Africa", "Togo", "Tunisia",
    "Australia", "China", "Indonesia", "Iran", "Iraq", "Japan", "Jordan", "Korea, North", "Korea, South", "Kuwait", "Qatar", "Saudi Arabia",
    "United Arab Emirates", "Uzbekistan",
    "New Zealand",
}
assert WORLD_CUP <= set(NATIONS)

# 월드컵 출전국 중 FIFA 랭킹 100위 밖 (2026년 11월 발표 기준) → 서버4에 안 나옴. 랭킹이 바뀌면 여기만 고치면 됨
OUT_OF_TOP100 = {"El Salvador", "Trinidad and Tobago", "Togo", "Indonesia", "Korea, North", "Kuwait", "Cuba"}

# 월드컵 본선에 나간 적은 없지만 FIFA 랭킹 100위 안인 나라 (2026년 11월 발표 기준) → 서버4에 나옴
TOP100_NO_WC = {
    "Venezuela", "Mali", "Burkina Faso", "Albania", "North Macedonia", "Georgia", "Finland", "Montenegro", "Kosovo", "Guinea", "Oman",
    "Benin", "Gabon", "Syria", "Uganda", "Thailand", "Zambia", "Palestine", "Belarus", "Bahrain", "Guatemala", "Mozambique", "Vietnam",
    "Tajikistan",
}
SERVER4 = (WORLD_CUP - OUT_OF_TOP100) | TOP100_NO_WC  # 서버4에 나오는 나라 = FIFA 랭킹 100위 안
assert SERVER4 <= set(NATIONS) and len(SERVER4) == 100
