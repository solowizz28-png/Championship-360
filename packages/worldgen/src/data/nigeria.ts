
// Nigeria world data draft. Locality names sourced from Open Admin Data Nigeria (CC-BY-4.0),
// which identifies OCHA COD-AB and INEC among its sources:
// https://github.com/open-admin-data/nigeria-administrative-divisions
// Direct comparison with the original HDX COD-AB download remains outstanding.
// LGA ethnic weights are intentionally empty; name groups remain unreviewed.
import type { WorldData } from '../types.ts';

const RAW_LGAS = String.raw`Abia|Aba North~Aba South~Arochukwu~Bende~Ikwuano~Isiala-Ngwa North~Isiala-Ngwa South~Isiukwuato~Obi Ngwa~Ohafia~Osisioma Ngwa~Ugwunagbo~Ukwa East~Ukwa West~Umu-Nneochi~Umuahia North~Umuahia South
Borno|Abadam~Askira/Uba~Bama~Bayo~Biu~Chibok~Damboa~Dikwa~Gubio~Guzamala~Gwoza~Hawul~Jere~Kaga~Kala/Balge~Konduga~Kukawa~Kwaya Kusar~Mafa~Magumeri~Maiduguri~Marte~Mobbar~Monguno~Ngala~Nganzai~Shani
Federal Capital Territory|Abaji~Abuja Municipal~Bwari~Gwagwalada~Kuje~Kwali
Akwa Ibom|Abak~Eastern Obolo~Eket~Esit - Eket~Essien Udim~Etim Ekpo~Etinan~Ibeno~Ibesikpo Asutan~Ibiono Ibom~Ika~Ikono~Ikot Abasi~Ikot Ekpene~Ini~Itu~Mbo~Mkpat Enin~Nsit Atai~Nsit Ibom~Nsit Ubium~Obot Akara~Okobo~Onna~Oron~Oruk Anam~Udung Uko~Ukanafun~Uruan~Urue-Offong/Oruko~Uyo
Ebonyi|Abakaliki~Afikpo North~Afikpo South~Ebonyi~Ezza North~Ezza South~Ikwo~Ishielu~Ivo~Izzi~Ohaozara~Ohaukwu~Onicha
Ogun|Abeokuta North~Abeokuta South~Ado-Odo/Ota~Egbado North~Egbado South~Ewekoro~Ifo~Ijebu East~Ijebu North~Ijebu North East~Ijebu Ode~Ikenne~Imeko-Afon~Ipokia~Obafemi-Owode~Odeda~Odogbolu~Ogun waterside~Remo North~Shagamu
Cross River|Abi~Akamkpa~Akpabuyo~Bakassi~Bekwara~Biase~Boki~Calabar-Municipal~Calabar South~Etung~Ikom~Obanliku~Obubra~Obudu~Odukpani~Ogoja~Yakurr~Yala
Imo|Aboh-Mbaise~Ahiazu-Mbaise~Ehime-Mbano~Ezinihitte~Ideato North~Ideato South~Ihitte/Uboma~Ikeduru~Isiala Mbano~Isu~Mbaitoli~Ngor-Okpala~Njaba~Nkwerre~Nwangele~Obowo~Oguta~Ohaji/Egbema~Okigwe~Orlu~Orsu~Oru East~Oru West~Owerri-Municipal~Owerri North~Owerri West~Unuimo
Rivers|Abua/Odual~Ahoada East~Ahoada West~Akuku Toru~Andoni~Asari-Toru~Bonny~Degema~Eleme~Emohua~Etche~Gokana~Ikwerre~Khana~Obia/Akpor~Ogba/Egbema/Ndoni~Ogu/Bolo~Okrika~Omumma~Opobo/Nkoro~Oyigbo~Port-Harcourt~Tai
Kogi|Adavi~Ajaokuta~Ankpa~Bassa~Dekina~Ibaji~Idah~Igalamela-Odolu~Ijumu~Kabba/Bunu~Kogi~Lokoja~Mopa-Muro~Ofu~Ogori/Magongo~Okehi~Okene~Olamabolo~Omala~Yagba East~Yagba West
Benue|Ado~Agatu~Apa~Buruku~Gboko~Guma~Gwer East~Gwer West~Katsina-Ala~Konshisha~Kwande~Logo~Makurdi~Obi~Ogbadibo~Ohimini~Oju~Okpokwu~Oturkpo~Tarka~Ukum~Ushongo~Vandeikya
Ekiti|Ado Ekiti~Aiyekire (Gbonyin)~Efon~Ekiti East~Ekiti South West~Ekiti West~Emure~Ido-Osi~Ijero~Ikere~Ikole~Ilejemeji~Irepodun/Ifelodun~Ise/Orun~Moba~Oye
Oyo|Afijio~Akinyele~Atiba~Atigbo~Egbeda~Ibadan North~Ibadan North East~Ibadan North West~Ibadan South East~Ibadan South West~Ibarapa Central~Ibarapa East~Ibarapa North~Ido~Irepo~Iseyin~Itesiwaju~Iwajowa~Kajola~Lagelu~Ogbomosho North~Ogbomosho South~Ogo Oluwa~Olorunsogo~Oluyole~Ona-Ara~Orelope~Ori Ire~Oyo East~Oyo West~Saki East~Saki West~Surulere
Niger|Agaie~Agwara~Bida~Borgu~Bosso~Chanchaga~Edati~Gbako~Gurara~Katcha~Kontagora~Lapai~Lavun~Magama~Mariga~Mashegu~Mokwa~Muya~Paikoro~Rafi~Rijau~Shiroro~Suleja~Tafa~Wushishi
Lagos|Agege~Ajeromi-Ifelodun~Alimosho~Amuwo-Odofin~Apapa~Badagry~Epe~Eti-Osa~Ibeju/Lekki~Ifako-Ijaye~Ikeja~Ikorodu~Kosofe~Lagos Island~Lagos Mainland~Mushin~Ojo~Oshodi-Isolo~Shomolu~Surulere
Anambra|Aguata~Anambra East~Anambra West~Anaocha~Awka North~Awka South~Ayamelum~Dunukofia~Ekwusigo~Idemili North~Idemili South~Ihiala~Njikoka~Nnewi North~Nnewi South~Ogbaru~Onitsha North~Onitsha South~Orumba North~Orumba South~Oyi
Osun|Aiyedade~Aiyedire~Atakumosa East~Atakumosa West~Boluwaduro~Boripe~Ede North~Ede South~Egbedore~Ejigbo~Ife Central~Ife East~Ife North~Ife South~Ifedayo~Ifelodun~Ila~Ilesha East~Ilesha West~Irepodun~Irewole~Isokan~Iwo~Obokun~Odo-Otin~Ola-oluwa~Olorunda~Oriade~Orolu~Osogbo
Kano|Ajingi~Albasu~Bagwai~Bebeji~Bichi~Bunkure~Dala~Dambatta~Dawakin Kudu~Dawakin Tofa~Doguwa~Fagge~Gabasawa~Garko~Garum Mallam~Gaya~Gezawa~Gwale~Gwarzo~Kabo~Kano Municipal~Karaye~Kibiya~Kiru~Kumbotso~Kunchi~Kura~Madobi~Makoda~Minjibir~Nasarawa~Rano~Rimin Gado~Rogo~Shanono~Sumaila~Takai~Tarauni~Tofa~Tsanyawa~Tudun Wada~Ungogo~Warawa~Wudil
Gombe|Akko~Balanga~Billiri~Dukku~Funakaye~Gombe~Kaltungo~Kwami~Nafada~Shomgom~Yamaltu/Deba
Edo|Akoko-Edo~Egor~Esan Central~Esan North East~Esan South East~Esan West~Etsako Central~Etsako East~Etsako West~Igueben~Ikpoba-Okha~Oredo~Orhionmwon~Ovia North East~Ovia South West~Owan East~Owan West~Uhunmwonde
Ondo|Akoko North East~Akoko North West~Akoko South East~Akoko South West~Akure North~Akure South~Ese-Odo~Idanre~Ifedore~Ilaje~Ile-Oluji-Okeigbo~Irele~Odigbo~Okitipupa~Ondo East~Ondo West~Ose~Owo
Nasarawa|Akwanga~Awe~Doma~Karu~Keana~Keffi~Kokona~Lafia~Nasarawa~Nasarawa-Eggon~Obi~Toto~Wamba
Kebbi|Aleiro~Arewa-Dandi~Argungu~Augie~Bagudo~Birnin Kebbi~Bunza~Dandi~Fakai~Gwandu~Jega~Kalgo~Koko/Besse~Maiyama~Ngaski~Sakaba~Shanga~Suru~Wasagu/Danko~Yauri~Zuru
Bauchi|Alkaleri~Bauchi~Bogoro~Damban~Darazo~Dass~Gamawa~Ganjuwa~Giade~Itas/Gadau~Jama'are~Katagum~Kirfi~Misau~Ningi~Shira~Tafawa-Balewa~Toro~Warji~Zaki
Enugu|Aninri~Awgu~Enugu East~Enugu North~Enugu South~Ezeagu~Igbo-Etiti~Igbo-Eze North~Igbo-Eze South~Isi-Uzo~Nkanu East~Nkanu West~Nsukka~Oji-River~Udenu~Udi~Uzo-Uwani
Delta|Aniocha North~Aniocha South~Bomadi~Burutu~Ethiope East~Ethiope West~Ika North East~Ika South~Isoko North~Isoko South~Ndokwa East~Ndokwa West~Okpe~Oshimili North~Oshimili South~Patani~Sapele~Udu~Ughelli North~Ughelli South~Ukwuani~Uvwie~Warri North~Warri South~Warri South West
Zamfara|Anka~Bakura~Birnin Magaji~Bukkuyum~Bungudu~Gummi~Gusau~Kaura Namoda~Maradun~Maru~Shinkafi~Talata Mafara~Tsafe~Zurmi
Taraba|Ardo-Kola~Bali~Donga~Gashaka~Gassol~Ibi~Jalingo~Karim-Lamido~Kurmi~Lau~Sardauna~Takum~Ussa~Wukari~Yorro~Zing
Kwara|Asa~Baruten~Edu~Ekiti~Ifelodun~Ilorin East~Ilorin South~Ilorin West~Irepodun~Isin~Kaiama~Moro~Offa~Oke-Ero~Oyun~Pategi
Jigawa|Auyo~Babura~Biriniwa~Birni Kudu~Buji~Dutse~Gagarawa~Garki~Gumel~Guri~Gwaram~Gwiwa~Hadejia~Jahun~Kafin Hausa~Kaugama~Kazaure~Kiri Kasamma~Kiyawa~Maigatari~Malam Madori~Miga~Ringim~Roni~Sule-Tankarkar~Taura~Yankwashi
Yobe|Bade~Bursari~Damaturu~Fika~Fune~Geidam~Gujba~Gulani~Jakusko~Karasuwa~Machina~Nangere~Nguru~Potiskum~Tarmua~Yunusari~Yusufari
Katsina|Bakori~Batagarawa~Batsari~Baure~Bindawa~Charanchi~Dan Musa~Dandume~Danja~Daura~Dutsi~Dutsin-Ma~Faskari~Funtua~Ingawa~Jibia~Kafur~Kaita~Kankara~Kankia~Katsina~Kurfi~Kusada~Mai'adua~Malumfashi~Mani~Mashi~Matazu~Musawa~Rimi~Sabuwa~Safana~Sandamu~Zango
Plateau|Barikin Ladi~Bassa~Bokkos~Jos East~Jos North~Jos South~Kanam~Kanke~Langtang North~Langtang South~Mangu~Mikang~Pankshin~Qua'an Pan~Riyom~Shendam~Wase
Sokoto|Binji~Bodinga~Dange-Shuni~Gada~Goronyo~Gudu~Gwadabawa~Illela~Isa~Kebbe~Kware~Rabah~Sabon Birni~Shagari~Silame~Sokoto North~Sokoto South~Tambuwal~Tangaza~Tureta~Wamako~Wurno~Yabo
Kaduna|Birnin-Gwari~Chikun~Giwa~Igabi~Ikara~Jaba~Jema'a~Kachia~Kaduna North~Kaduna South~Kagarko~Kauru~Kaura~Kajuru~Kubau~Kudan~Lere~Markafi~Sabon-Gari~Sanga~Soba~Zango-Kataf~Zaria
Bayelsa|Brass~Ekeremor~Kolokuma/Opokuma~Nembe~Ogbia~Sagbama~Southern Ijaw~Yenegoa
Adamawa|Demsa~Fufore~Ganye~Girei~Gombi~Guyuk~Hong~Jada~Lamurde~Madagali~Maiha~Mayo-Belwa~Michika~Mubi North~Mubi South~Numan~Shelleng~Song~Toungo~Yola North~Yola South`;

const ZONES: Record<string, string> = {
  "Abia": "South East",
  "Adamawa": "North East",
  "Akwa Ibom": "South South",
  "Anambra": "South East",
  "Bauchi": "North East",
  "Bayelsa": "South South",
  "Benue": "North Central",
  "Borno": "North East",
  "Cross River": "South South",
  "Delta": "South South",
  "Ebonyi": "South East",
  "Edo": "South South",
  "Ekiti": "South West",
  "Enugu": "South East",
  "Gombe": "North East",
  "Imo": "South East",
  "Jigawa": "North West",
  "Kaduna": "North West",
  "Kano": "North West",
  "Katsina": "North West",
  "Kebbi": "North West",
  "Kogi": "North Central",
  "Kwara": "North Central",
  "Lagos": "South West",
  "Nasarawa": "North Central",
  "Niger": "North Central",
  "Ogun": "South West",
  "Ondo": "South West",
  "Osun": "South West",
  "Oyo": "South West",
  "Plateau": "North Central",
  "Rivers": "South South",
  "Sokoto": "North West",
  "Taraba": "North East",
  "Yobe": "North East",
  "Zamfara": "North West",
  "Federal Capital Territory": "North Central"
};

const localities = RAW_LGAS.split(String.fromCharCode(10)).flatMap((line) => {
  const [state, rawNames] = line.split('|');
  const zone = ZONES[state];
  if (!zone) throw new Error(`Missing geopolitical zone for ${state}`);
  return rawNames.split('~').map((name) => ({ name, state, zone, ethnic: {} }));
});

const palette = ['#E5722F','#252B27','#687B50','#F1EFE5'] as const;
const pairs = [[0,1],[2,3],[1,0],[3,2],[0,3],[2,1],[1,3],[3,0]] as const;
const groups = [
  ['nature',['Harmattan','Baobab','Savanna','Mangrove','Rapids','Hornbill','Laterite','Lagoon']],
  ['astrology',['Eclipse','Zenith','Orion','Pleiades','Equinox','Comet','Sirius','Solstice']],
  ['culture',['Drummers','Adire','Durbar','Calabash','Ankara','Highlife','Juju']],
] as const;
let glyph = 0;
const elements = groups.flatMap(([category, names]) => names.map((name) => {
  const [a,b] = pairs[glyph % pairs.length];
  return { name, category, colourA: palette[a], colourB: palette[b], glyph: glyph++ };
}));

export const NIGERIA_DATA: WorldData = {
  country: 'NG', localities, elements,
  names: {
    groups: [
      { label:'yoruba', reviewed:false, given:['Tunde','Femi','Segun','Kunle','Bayo','Dapo','Sola','Yemi','Wale','Tobi'], surnames:['Adeyemi','Ogunleye','Balogun','Adebayo','Olawale','Ajayi','Ogundipe','Adeleke'] },
      { label:'igbo', reviewed:false, given:['Chidi','Emeka','Nnamdi','Obinna','Ikenna','Chukwuma','Ifeanyi','Kelechi'], surnames:['Okafor','Nwosu','Eze','Obi','Okonkwo','Nwankwo','Chukwu','Anyanwu'] },
      { label:'hausa', reviewed:false, given:['Musa','Ibrahim','Abubakar','Sani','Yusuf','Aliyu','Garba','Umar'], surnames:['Bello','Abdullahi','Mohammed','Lawal','Suleiman','Gambo','Haruna','Danjuma'] },
    ],
    urbanGiven:['Kelvin','Emmanuel','Prince','Daniel','Michael','Chris','Victor','Samuel','David','Joseph','Godwin','Success','Blessing','Destiny','Jerry','Marvin'],
    nicknames:['Skillz','Chairman','Speedy','Gaffer','Rocket','The Wall','Magic','Small'],
    blocklist:['victor osimhen','wilfred ndidi','ahmed musa','jay-jay okocha','nwankwo kanu','john obi mikel','samuel eto'],
  },
};

if (localities.length !== 774) throw new Error(`Expected 774 localities; found ${localities.length}`);
if (new Set(localities.map(({state}) => state)).size !== 37) throw new Error('Expected 36 states plus FCT');
