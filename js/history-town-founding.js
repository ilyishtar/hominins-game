// Founding years of the towns the historical starts place (js/history-starts.js historicalPlace): CE years, negative for BCE
// (-316 = 316 BCE). The earliest date a settlement of that name and site is attested as a town or seat (a fort, a colony, a
// chartered town, the first walls), not prehistoric occupation of the site. Approximate where the record is (c. dates rounded
// to the decade or century); omitted where nothing defensible is known. Sources: standard histories and encyclopaedias.
'use strict';
const HistoryTownFounding = {
  // 1950 start
  'Guatemala City': 1776,      // Nueva Guatemala de la Asunción, refounded after the Antigua earthquakes
  'Havana': 1519,              // Spanish villa moved to its present harbour site
  'Quito': 1534,               // Spanish foundation
  'La Paz': 1548,              // Spanish foundation
  'Asunción': 1537,            // Spanish fort
  'Montevideo': 1724,          // Spanish fort (town formally founded 1726)
  'Bogotá': 1538,              // Spanish foundation
  'Caracas': 1567,             // Spanish foundation
  'Lima': 1535,                // Spanish foundation (Ciudad de los Reyes)
  'Santiago': 1541,            // Spanish foundation
  'Buenos Aires': 1536,        // first Spanish foundation (refounded 1580)
  'Rio de Janeiro': 1565,      // Portuguese foundation
  'Mexico City': 1325,         // Tenochtitlan, traditional (Spanish city 1521)
  'Ottawa': 1826,              // Bytown
  'Washington': 1791,          // federal city laid out
  'Monrovia': 1822,            // American Colonization Society settlement
  'Addis Ababa': 1886,         // founded by Menelik II and Taytu
  'Cairo': 969,                // Fatimid al-Qahira
  'Pretoria': 1855,            // Boer foundation
  'Jerusalem': -1900,          // c.; Rushalimum in the Egyptian Execration texts
  'Amman': -1000,              // c.; Rabbath Ammon, Ammonite capital
  'Damascus': -1450,           // c.; in Thutmose III's town lists
  'Baghdad': 762,              // Round City of al-Mansur
  'Taiz': 1170,                // c.; Ayyubid seat
  'Riyadh': 1746,              // c.; walled by Dahham ibn Dawwas
  'Dublin': 841,               // Viking longphort
  'Bern': 1191,                // Zähringer foundation
  'Vienna': 97,                // c.; Roman legionary fortress Vindobona
  'Copenhagen': 1167,          // Bishop Absalon's castle
  'Brussels': 979,             // traditional
  'Amsterdam': 1275,           // toll privilege, first record
  'Lisbon': -138,              // Olisipo fortified by Rome (pre-Roman town older)
  'Tirana': 1614,              // founded by Sulejman Pasha Bargjini
  'Athens': -1400,             // c.; Mycenaean citadel
  'Sofia': 100,                // c.; Roman Serdica (Ulpia Serdica under Trajan)
  'Budapest': 89,              // c.; Roman Aquincum (city united 1873)
  'Prague': 880,               // c.; Prague Castle
  'Bucharest': 1459,           // first record (Vlad III's charter)
  'Belgrade': -280,            // c.; Celtic Singidunum
  'Helsinki': 1550,            // founded by Gustav Vasa
  'Oslo': 1048,                // traditional (Harald Hardrada)
  'Stockholm': 1252,           // first record
  'Warsaw': 1300,              // c.; first record 1313
  'East Berlin': 1237,         // Cölln first recorded (Berlin 1244)
  'West Berlin': 1237,         // Cölln first recorded (Berlin 1244)
  'Bonn': -11,                 // c.; Roman fort Bonna
  'Rome': -753,                // traditional
  'Madrid': 865,               // c.; Mayrit fortress of Muhammad I
  'London': 47,                // c.; Roman Londinium
  'Paris': -52,                // Lutetia, first recorded by Caesar
  'Ankara': -700,              // c.; Phrygian Ancyra
  'Kabul': 150,                // c.; Kabura in Ptolemy
  'Karachi': 1729,             // fortified town of Kolachi
  'Tehran': 1553,              // walled by Tahmasp I
  'Kathmandu': 723,            // traditional (Kantipur)
  'Colombo': 1517,             // Portuguese fort
  'Rangoon': 1755,             // Alaungpaya's Yangon on Dagon
  'Bangkok': 1782,             // Rattanakosin royal capital (customs town earlier)
  'Taipei': 1875,              // Taipeh prefecture
  'Pyongyang': -108,           // Lelang commandery seat (Han)
  'Seoul': -18,                // traditional (Baekje Wiryeseong)
  'Ulaanbaatar': 1639,         // Örgöö, mobile monastery seat
  'Tokyo': 1457,               // Edo Castle
  'Manila': 1571,              // Spanish foundation
  'Jakarta': 1527,             // traditional (Jayakarta)
  'Wellington': 1840,          // New Zealand Company settlement
  'Canberra': 1913,            // named and founded
  'New Delhi': 1911,           // foundation stone
  'Beijing': -1045,            // c.; Ji, capital of Yan
  'Moscow': 1147,              // first record
  'Benghazi': -525,            // c.; Euesperides (Berenice 249 BCE)
  'Reykjavík': 874,            // traditional (Ingólfr Arnarson)
  'Beirut': -1350,             // c.; Biruta in the Amarna letters
  'Punakha': 1637,             // Punakha Dzong
  'Gangtok': 1894,             // Sikkim capital moved there
  'Lhasa': 640,                // c.; Songtsen Gampo's capital
  'Port-au-Prince': 1749,      // French foundation
  'Ciudad Trujillo': 1498,     // Santo Domingo, Spanish foundation
  'Panama City': 1519,         // Spanish foundation (moved 1673)
  'Tegucigalpa': 1578,         // Spanish mining town
  'San Salvador': 1525,        // Spanish foundation
  'Managua': 1819,             // made a villa
  'San José': 1738,            // Spanish foundation
  'Saarbrücken': 999,          // castle first recorded
  'Port Vila': 1889,           // c.; Franceville commune
  'Luxembourg': 963,           // Siegfried's castle
  'Trieste': -50,              // c.; Roman colony Tergeste
  'Monaco': 1215,              // Genoese fortress
  'San Marino': 301,           // traditional
  'Vatican City': 1929,        // Lateran Treaty
  'Malmö': 1275,               // c.; first record
  'Atlanta': 1837,             // Terminus
  'Miami': 1896,               // incorporated
  'St. Louis': 1764,           // French trading post
  'Denver': 1858,              // gold-rush town
  'New York': 1624,            // Dutch post (New Amsterdam)
  'Chicago': 1803,             // Fort Dearborn
  'Los Angeles': 1781,         // Spanish pueblo
  'Philadelphia': 1682,        // Penn's foundation
  'Detroit': 1701,             // French fort
  'Boston': 1630,              // Puritan foundation
  'San Francisco': 1776,       // Spanish presidio and mission
  'New Orleans': 1718,         // French foundation
  'Seattle': 1851,             // Denny party settlement
  'Houston': 1836,             // founded by the Allen brothers
  'Honolulu': 1845,            // Hawaiian royal capital
  'San Juan': 1521,            // Spanish town moved from Caparra
  'Anchorage': 1914,           // railway camp
  'Juneau': 1880,              // gold-rush camp
  'Agana': 1668,               // Spanish mission
  'Naha': 1400,                // c.; port of Chūzan
  'Montreal': 1642,            // Ville-Marie
  'Toronto': 1793,             // York
  'Vancouver': 1870,           // Granville townsite
  'Winnipeg': 1822,            // Fort Garry
  'Quebec City': 1608,         // Champlain's habitation
  "St. John's": 1583,          // claimed by Gilbert (seasonal fishing station earlier)
  'Halifax': 1749,             // British foundation
  'Guadalajara': 1542,         // Spanish foundation, present site
  'Monterrey': 1596,           // Spanish foundation
  'São Paulo': 1554,           // Jesuit mission
  'Salvador': 1549,            // Portuguese capital
  'Recife': 1537,              // Portuguese settlement
  'Manaus': 1669,              // Fort São José da Barra
  'Córdoba': 1573,             // Spanish foundation
  'Medellín': 1616,            // San Lorenzo de Aburrá
  'Valparaíso': 1536,          // Spanish port
  'Cuzco': 1200,               // c.; Inca capital, traditional
  'Sucre': 1538,               // La Plata, Spanish foundation
  'Santiago de Cuba': 1515,    // Spanish foundation
  'Manchester': 79,            // c.; Roman fort Mamucium
  'Birmingham': 1166,          // market charter
  'Glasgow': 1175,             // c.; burgh charter
  'Liverpool': 1207,           // chartered
  'Edinburgh': 1124,           // c.; royal burgh under David I
  'Cardiff': 1081,             // c.; Norman castle
  'Belfast': 1613,             // chartered
  'Kingston': 1692,            // founded after the Port Royal earthquake
  'Bridgetown': 1628,          // English settlement
  'Port of Spain': 1757,       // Spanish capital moved there
  'Georgetown': 1781,          // British foundation (Longchamps/Stabroek)
  'Belize City': 1638,         // traditional (Baymen)
  'Nassau': 1670,              // Charles Town
  'Hong Kong': 1841,           // Victoria, British settlement
  'Singapore': 1819,           // Raffles' foundation
  'Kuala Lumpur': 1857,        // tin-mining town
  'George Town': 1786,         // Francis Light's foundation
  'Ibadan': 1829,              // war camp founded
  'Kano': 999,                 // traditional (Bagauda)
  'Accra': 1650,               // c.; Ga town and European forts
  'Freetown': 1792,            // settlement of the Nova Scotians
  'Nairobi': 1899,             // railway depot
  'Mombasa': 1151,             // described by al-Idrisi
  'Kampala': 1890,             // Lugard's fort
  'Dar es Salaam': 1865,       // founded by Sultan Majid
  'Zanzibar': 1840,            // c.; Sultan Said's capital
  'Salisbury': 1890,           // Fort Salisbury
  'Lusaka': 1905,              // railway siding
  'Khartoum': 1821,            // Egyptian military camp
  'Tripoli': -700,             // c.; Phoenician Oea
  'Aden': 50,                  // c.; Eudaimon Arabia in the Periplus
  'Nicosia': 965,              // c.; Byzantine capital of Cyprus
  'Valletta': 1566,            // Knights' foundation
  'Suva': 1870,                // c.; settler town (capital 1882)
  'Bordeaux': -300,            // c.; Burdigala, Gaulish emporium
  'Lyon': -43,                 // Roman colony Lugdunum
  'Marseille': -600,           // Phocaean Massalia
  'Algiers': 950,              // c.; founded by Buluggin ibn Ziri
  'Oran': 903,                 // Andalusian foundation
  'Casablanca': 1770,          // c.; rebuilt by Mohammed III
  'Rabat': 1150,               // c.; Almohad ribat
  'Tunis': -400,               // c.; Tynes in Diodorus
  'Dakar': 1857,               // French post
  'Abidjan': 1903,             // c.; French colonial town
  'Brazzaville': 1880,         // de Brazza's post
  'Yaoundé': 1889,             // German post
  'Tananarive': 1610,          // traditional
  'Djibouti': 1888,            // French foundation
  'Hanoi': 1010,               // Thang Long
  'Saigon': 1698,              // Gia Định
  'Phnom Penh': 1434,          // traditional, royal capital
  'Vientiane': 1560,           // Lan Xang capital
  'Pondicherry': 1674,         // French post
  'Cayenne': 1643,             // French settlement
  'Léopoldville': 1881,        // Stanley's post
  'Élisabethville': 1910,      // Belgian foundation
  'Luanda': 1576,              // Portuguese foundation
  'Lourenço Marques': 1781,    // Portuguese fort
  'Macao': 1557,               // Portuguese settlement
  'Panjim': 1843,              // capital of Portuguese India
  'Dili': 1769,                // Portuguese capital
  'Rotterdam': 1340,           // city rights
  'The Hague': 1248,           // Count William II's hall
  'Paramaribo': 1650,          // English settlement
  'Hollandia': 1910,           // Dutch post
  'Willemstad': 1634,          // Dutch foundation
  'Godthåb': 1728,      // Danish colony
  'Akureyri': 1786,            // trading charter
  'Milan': -600,               // traditional (Insubres)
  'Naples': -470,              // c.; Neapolis (Parthenope earlier)
  'Turin': -28,                // c.; Augusta Taurinorum
  'Palermo': -734,             // c.; Phoenician Ziz
  'Mogadishu': 900,            // c.; Arab-Somali port
  'Hamburg': 810,              // c.; Hammaburg
  'Munich': 1158,              // first record
  'Cologne': -38,              // c.; Oppidum Ubiorum
  'Frankfurt am Main': 794,    // first record
  'Leipzig': 1015,             // urbs Libzi
  'Dresden': 1206,             // first record
  'Kraków': 965,               // c.; first record
  'Łódź': 1423,                // town rights
  'Bratislava': 907,           // Brezalauspurc
  'Zagreb': 1094,              // diocese founded
  'Sarajevo': 1461,            // Ottoman foundation
  'Ljubljana': 14,             // c.; Roman Emona
  'El Aaiún': 1938,            // Spanish foundation
  'Villa Cisneros': 1884,      // Spanish post
  'Barcelona': -15,            // c.; Roman Barcino
  'Valencia': -138,            // Roman Valentia
  'Tétouan': 1307,             // c.; Marinid kasbah
  'Istanbul': -667,            // traditional (Byzantion)
  'İzmir': -1000,              // c.; Old Smyrna
  'Alexandria': -331,          // Alexander's foundation
  'Gaza': -1500,               // c.; Egyptian stronghold under Thutmose III
  'East Jerusalem': -1900,     // c.; Rushalimum in the Execration texts
  'Nablus': 72,                // Flavia Neapolis
  'Tel Aviv': 1909,            // Ahuzat Bayit
  'Haifa': 1761,               // refounded by Zahir al-Umar
  'Johannesburg': 1886,        // gold-rush town
  'Cape Town': 1652,           // Dutch station
  'Durban': 1824,              // Port Natal
  'Windhoek': 1840,            // Jonker Afrikaner's settlement
  'Leningrad': 1703,           // St Petersburg
  'Kiev': 482,                 // traditional
  'Kharkov': 1654,             // fort
  'Odessa': 1794,              // Russian foundation
  'Minsk': 1067,               // first record
  'Riga': 1201,                // Bishop Albert's foundation
  'Tallinn': 1154,             // on al-Idrisi's map
  'Vilnius': 1323,             // first record
  'Stalingrad': 1589,          // Tsaritsyn fort
  'Sverdlovsk': 1723,          // Yekaterinburg ironworks fort
  'Novosibirsk': 1893,         // railway bridge settlement
  'Vladivostok': 1860,         // Russian post
  'Alma-Ata': 1854,            // Verny fort
  'Tbilisi': 479,              // traditional (Vakhtang Gorgasali)
  'Yerevan': -782,             // Erebuni fortress
  'Kishinev': 1436,            // first record
  'Calcutta': 1690,            // Job Charnock's settlement
  'Bombay': 1534,              // Portuguese Bombaim
  'Madras': 1639,              // Fort St George
  'Hyderabad': 1591,           // Qutb Shahi foundation
  'Bangalore': 1537,           // Kempe Gowda's fort
  'Ahmedabad': 1411,           // Ahmad Shah's foundation
  'Benares': -600,             // c.; Kashi, mahajanapada capital
  'Srinagar': 550,             // c.; Pravarapura
  'Dacca': 1608,               // Mughal provincial capital
  'Lahore': 982,               // first record (Hudud al-Alam)
  'Peshawar': 100,             // c.; Kushan Purushapura
  'Shanghai': 1292,            // county seat
  'Tianjin': 1404,             // Tianjin Wei garrison
  'Nanjing': -472,             // traditional (Yue city)
  'Guangzhou': -214,           // Qin Panyu
  'Wuhan': 223,                // Wuchang walled by Sun Quan
  'Chongqing': -316,           // capital of Ba, walled by Zhang Yi after Qin's conquest
  'Chengdu': -311,             // walled by Zhang Yi
  "Xi'an": -202,               // Han Chang'an
  'Shenyang': -300,            // c.; Hou city of Yan
  'Harbin': 1898,              // railway town
  'Dihua': 1763,               // Qing fort
  'Tainan': 1624,              // Dutch Fort Zeelandia
  'Osaka': 645,                // Naniwa capital
  'Nagoya': 1610,              // castle town
  'Yokohama': 1859,            // treaty port
  'Kyoto': 794,                // Heian-kyō
  'Sapporo': 1868,             // colonial capital planned
  'Hiroshima': 1589,           // castle town
  'Kaesong': 919,              // Goryeo capital
  'Wonsan': 1880,              // open port
  'Mandalay': 1857,            // royal capital
  'Surabaya': 1293,            // traditional
  'Bandung': 1810,             // Dutch regency seat
  'Yogyakarta': 1755,          // sultanate capital
  'Cebu': 1565,                // Spanish foundation
  'Sydney': 1788,              // First Fleet
  'Melbourne': 1835,           // settler foundation
  'Brisbane': 1825,            // Moreton Bay penal settlement
  'Perth': 1829,               // Swan River Colony
  'Port Moresby': 1873,        // c.; mission and port
  'Auckland': 1840,            // colonial capital
  'Christchurch': 1850,        // Canterbury Association
  'Basra': 636,                // Arab garrison town
  'Jeddah': 647,               // port of Mecca under Uthman
  'Aleppo': -2400,             // c.; Halab in the Ebla texts

  // 1 CE start
  'Verlamion': -20,            // c.; Catuvellaunian oppidum
  'Camulodunon': -20,          // c.; Trinovantian oppidum
  'Calleva': -20,              // c.; Atrebatic oppidum
  'Sepphoris': -100,           // c.; Hasmonean town
  'Paneas': -3,                // c.; Caesarea Philippi, Philip's foundation
  'Petra': -312,               // Nabataean stronghold in Diodorus
  'Iol Caesarea': -25,         // Juba II's capital
  'Sebaste (Kabeira)': -70,    // c.; Mithridatic palace at Kabeira
  'Mtskheta (Armaztsikhe)': -300, // traditional (Pharnavaz)
  'Samosata': -160,            // c.; capital of Commagene
  'Panticapaeum': -600,        // c.; Milesian colony
  'Sarmizegetusa': -50,        // c.; Dacian royal capital
  'Artaxata': -176,            // Artaxias I's capital
  'Roma': -753,                // traditional
  'Meroë': -590,               // c.; Kushite royal seat
  'Garama': -500,              // c.; Garamantian capital
  'Aksum': -100,               // c.; Aksumite capital
  'Zafar': -110,               // c.; Himyarite capital
  'Shabwa': -800,              // c.; capital of Hadramawt
  'Ctesiphon': -120,           // c.; Parthian winter capital
  'Bactra': -500,              // c.; Achaemenid satrapal seat
  'Saketa (Ayodhya)': -600,    // c.; Kosala town
  'Kaushambi': -600,           // c.; capital of Vatsa
  'Mahasthangarh': -300,       // c.; Pundranagara, Mauryan inscription
  'Chandraketugarh': -300,     // c.; walled town
  'Ujjayini': -600,            // c.; capital of Avanti
  'Girinagara (Girnar)': -300, // c.; Mauryan seat, Sudarshana lake
  'Dhanyakataka': -200,        // c.; Satavahana town
  'Taxila': -500,              // c.; Bhir Mound city
  'Mathura': -500,             // c.; capital of Surasena
  'Ahichchhatra': -600,        // c.; capital of North Panchala
  'Besnagar (Vidisha)': -300,  // c.; walled town
  'Pataliputra': -490,         // c.; Ajatashatru's fort
  'Sisupalgarh': -300,         // c.; walled town
  'Pratishthana': -200,        // c.; Satavahana capital
  'Madurai': -300,             // c.; Pandya capital
  'Anuradhapura': -437,        // traditional (Pandukabhaya)
  'Jolbon (Huanren basin)': -37, // traditional (Goguryeo)
  'Saro (Gyeongju basin)': -57, // traditional (Silla)
  "Chang'an": -202,            // Han capital
  'Beikthano': -200,           // c.; Pyu walled town
  'Teotihuacan': -100,         // c.; city founded
  'Monte Albán': -500,         // c.; Zapotec capital
  'El Mirador': -600,          // c.; Maya city
  'Cuicuilco': -800,           // c.; town
  'Cholula': -500,             // c.; town
  'Calakmul': -400,            // c.; Maya city
  'Tikal': -400,               // c.; Maya city
  'Lamanai': -500,             // c.; Maya town
  'Izapa': -600,               // c.; ceremonial town
  'Takalik Abaj': -800,        // c.; town
  'Kaminaljuyú': -800,         // c.; town
  'Gallinazo Group': -200,     // c.; Virú town
  'Cahuachi': -100,            // c.; Nazca ceremonial centre
  'Pukará': -400,              // c.; town
  'Heliopolis in Egypt': -3000, // c.; Iunu
  'Memphis': -3000,            // traditional (Menes)
  'Thebes': -2100,             // c.; Waset rises as seat
  'Syene': -2000,              // c.; Swenet frontier town
  'Berenike': -275,            // c.; Ptolemaic port
  'Myos Hormos': -275,         // c.; Ptolemaic port
  'Cyrene': -631,              // Theran colony
  'Ptolemais in Cyrenaica': -250, // c.; refounded by Ptolemy III (port of Barca earlier)
  'Apollonia of Cyrene': -600, // c.; port of Cyrene
  'Berenike in Cyrenaica': -525, // c.; Euesperides (Berenice 249 BCE)
  'Lepcis Magna': -650,        // c.; Phoenician foundation
  'Sabratha': -500,            // c.; Phoenician trading post
  'Carthage': -814,            // traditional
  'Antioch on the Orontes': -300, // Seleucus I's foundation
  'Byblos': -3000,             // c.; walled town
  'Tyre': -2750,               // traditional (Herodotus)
  'Berytus': -1350,            // c.; Biruta in the Amarna letters
  'Ephesus': -1000,            // c.; traditional Ionian foundation
  'Miletus': -1300,            // c.; Millawanda in Hittite texts
  'Pergamon': -400,            // c.; first recorded by Xenophon
  'Nicaea': -316,              // Antigonia
  'Corinth': -900,             // c.; Dorian town
  'Thessalonica': -315,        // Cassander's foundation
  'Neapolis': -470,            // c.; Cumaean new city
  'Pompeii': -600,             // c.; Oscan town
  'Ostia': -620,               // traditional (Ancus Marcius)
  'Mediolanum': -600,          // traditional (Insubres)
  'Lugdunum': -43,             // Roman colony
  'Massalia': -600,            // Phocaean colony
  'Augusta Treverorum': -16,   // c.; Roman foundation
  'Tarraco': -218,             // Roman camp
  'Corduba': -169,             // c.; Roman foundation (Marcellus)
  'Augusta Emerita': -25,      // Roman colony
  'Gades': -1104,              // traditional
  'Caesarea Maritima': -22,    // Herod's foundation
  'Sebaste': -880,             // c.; Samaria, Omri's capital (renamed Sebaste 27 BCE)
  'Hegra': -100,               // c.; Nabataean town
  'Oboda': -300,               // c.; Nabataean station
  'Volubilis': -300,           // c.; Mauretanian town
  'Tingis': -500,              // c.; Punic port
  'Napata': -1450,             // c.; Egyptian frontier town under Thutmose III
  'Adulis': -250,              // c.; Ptolemaic-era port
  'Yeha': -800,                // c.; D'mt centre
  'Qana': -100,                // c.; Hadramite port
  'Seleucia on the Tigris': -305, // Seleucus I's foundation
  'Babylon': -2300,            // c.; first recorded under Akkad
  'Susa': -4000,               // c.; proto-urban centre
  'Ecbatana': -700,            // traditional (Deioces)
  'Nisa': -250,                // c.; Parthian royal seat
  'Margiana (Merv)': -500,     // c.; Achaemenid Erk Kala
  'Armavir': -776,             // Urartian Argishtikhinili
  'Trapezus (Trabzon)': -756,  // traditional (Sinopean colony)
  'Pharnacia': -183,           // c.; Pharnaces I's foundation
  'Phasis (Rioni estuary)': -600, // c.; Milesian colony
  'Dioscurias': -600,          // c.; Milesian colony
  'Pushkalavati': -500,        // c.; capital of Gandhara
  'Rajagriha': -600,           // c.; capital of Magadha
  'Vaishali': -600,            // c.; Licchavi capital
  'Kaveripattinam': -300,      // c.; Chola port
  'Luoyang': -1036,            // c.; Chengzhou, built by the Duke of Zhou
  'Linzi': -859,               // traditional, Qi capital
  'Guangling': -486,           // Hangou city of Wu
  'Jiangling': -689,           // traditional, Chu capital Ying
  'Panyu': -214,               // Qin commandery seat
  'Dongye': -202,              // c.; Minyue capital
  'Dunhuang': -111,            // Han commandery
  'Ji': -1045,                 // c.; capital of Yan
  'Xiangping': -300,           // c.; Liaodong commandery seat (Yan)
  'Lelang (Wangxian)': -108,   // Han commandery seat
  'Luy Lâu': -100,             // c.; Jiaozhi commandery seat
  'Nakbé': -800,               // c.; Maya town
  'Uaxactún': -600,            // c.; Maya town
  'Ceibal': -950,              // c.; Maya town
  'Early Tiwanaku': -500,      // c.; Tiwanaku I town
  'Jenné-jeno': -250,          // c.; founded
  'Yoshinogari': -300,         // c.; moated Yayoi settlement
  'Tamralipti': -300,          // c.; port town
  'Varanasi': -600,            // c.; Kashi, mahajanapada capital
};
if (typeof window !== 'undefined') window.HistoryTownFounding = HistoryTownFounding;
