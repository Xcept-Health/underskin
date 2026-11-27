/** French display names and short educational notes for BodyParts3D structures (source names are English FMA terms). */

const BASE: [RegExp, string][] = [
  // bones
  [/^frontal bone$/, 'Os frontal'], [/^parietal bone$/, 'Os pariétal'], [/^occipital bone$/, 'Os occipital'],
  [/^temporal bone$/, 'Os temporal'], [/^sphenoid bone$/, 'Os sphénoïde'], [/^ethmoid$/, 'Os ethmoïde'],
  [/^zygomatic bone$/, 'Os zygomatique'], [/^lacrimal bone$/, 'Os lacrymal'], [/^nasal bone$/, 'Os nasal'],
  [/^maxilla$/, 'Maxillaire'], [/^palatine bone$/, 'Os palatin'], [/^vomer$/, 'Vomer'], [/^mandible$/, 'Mandibule'],
  // brain
  [/^superior frontal gyrus$/, 'Gyrus frontal supérieur'], [/^middle frontal gyrus$/, 'Gyrus frontal moyen'],
  [/^precentral gyrus$/, 'Gyrus précentral (cortex moteur)'], [/^postcentral gyrus$/, 'Gyrus postcentral (cortex sensitif)'],
  [/^supramarginal gyrus$/, 'Gyrus supramarginal'], [/^angular gyrus$/, 'Gyrus angulaire'],
  [/^middle temporal gyrus$/, 'Gyrus temporal moyen'], [/^inferior temporal gyrus$/, 'Gyrus temporal inférieur'],
  [/^anterior part of superior temporal gyrus$/, 'Gyrus temporal supérieur (partie antérieure)'],
  [/^posterior part of superior temporal gyrus$/, 'Gyrus temporal supérieur (partie postérieure)'],
  [/^fusiform gyrus$/, 'Gyrus fusiforme'], [/^parahippocampal gyrus$/, 'Gyrus parahippocampique'],
  [/^cingulate gyrus$/, 'Gyrus cingulaire'], [/^accessory short gyrus$/, 'Gyrus court accessoire (insula)'],
  [/^insula$/, 'Insula'], [/^occipital lobe$/, 'Lobe occipital'], [/^superior parietal lobule precuneus$/, 'Lobule pariétal supérieur et précunéus'],
  [/^orbital gyri straight gyrus$/, 'Gyri orbitaires et gyrus droit'], [/^cerebellum$/, 'Cervelet'], [/^pons$/, 'Pont (tronc cérébral)'],
  [/^medulla oblongata$/, 'Bulbe rachidien'], [/^midbrain/, 'Mésencéphale'], [/^peduncle of midbrain$/, 'Pédoncule cérébral'],
  [/^thalamus$/, 'Thalamus'], [/^hippocampus$/, 'Hippocampe'], [/^amygdala$/, 'Amygdale'], [/^caudate nucleus$/, 'Noyau caudé'],
  [/^putamen$/, 'Putamen'], [/^corpus callosum$/, 'Corps calleux'], [/^lateral ventricle$/, 'Ventricule latéral'],
  [/^third ventricle$/, 'Troisième ventricule'], [/^fourth ventricle$/, 'Quatrième ventricule'], [/^cerebral aqueduct$/, 'Aqueduc cérébral'],
  [/^fornix of forebrain$/, 'Fornix'], [/^commissure of fornix/, 'Commissure du fornix'], [/^white matter/, 'Substance blanche'],
  [/^hypothalamus/, 'Hypothalamus'], [/^stria medullaris of thalamus$/, 'Strie médullaire du thalamus'],
  [/^choroid plexus/, 'Plexus choroïde'], [/^interventricular foramen$/, 'Foramen interventriculaire'],
  // eyes
  [/^eyeball$/, 'Globe oculaire'], [/^optic nerve$/, 'Nerf optique'], [/^optic chiasm$/, 'Chiasma optique'], [/^optic tract$/, 'Tractus optique'],
  // facial muscles
  [/^frontalis$/, 'Muscle frontal'], [/^occipitalis$/, 'Muscle occipital'], [/^temporalis$/, 'Muscle temporal'],
  [/^orbital part of orbicularis oculi$/, 'Orbiculaire de l’œil (partie orbitaire)'], [/^palpebral part of orbicularis oculi$/, 'Orbiculaire de l’œil (partie palpébrale)'],
  [/^orbicularis oris$/, 'Orbiculaire de la bouche'], [/^corrugator supercilii$/, 'Corrugateur du sourcil'], [/^procerus$/, 'Procérus'],
  [/^nasalis$/, 'Muscle nasal'], [/^depressor septi nasi$/, 'Abaisseur du septum nasal'],
  [/^levator labii superioris alaeque nasi$/, 'Releveur de la lèvre supérieure et de l’aile du nez'], [/^levator labii superioris$/, 'Releveur de la lèvre supérieure'],
  [/^levator anguli oris$/, 'Releveur de l’angle de la bouche'], [/^zygomaticus major$/, 'Grand zygomatique'], [/^zygomaticus minor$/, 'Petit zygomatique'],
  [/^risorius$/, 'Risorius'], [/^buccinator$/, 'Buccinateur'], [/^depressor anguli oris$/, 'Abaisseur de l’angle de la bouche'],
  [/^depressor labii inferioris$/, 'Abaisseur de la lèvre inférieure'], [/^mentalis$/, 'Muscle mentonnier'],
  [/^superficial part of masseter$/, 'Masséter (partie superficielle)'], [/^deep part of masseter$/, 'Masséter (partie profonde)'],
  // ---- body: organs
  [/^wall of heart$/, 'Cœur (paroi)'], [/^mitral valve$/, 'Valve mitrale'], [/^tricuspid valve$/, 'Valve tricuspide'], [/^pulmonary valve$/, 'Valve pulmonaire'],
  [/^aortic valve$/, 'Valve aortique'], [/papillary muscle/, 'Muscle papillaire'], [/coronary artery|interventricular branch|circumflex branch|marginal branch|stem of left coronary/, 'Artère coronaire'],
  [/cardiac vein/, 'Veine cardiaque'], [/^upper lobe of lung$/, 'Poumon, lobe supérieur'], [/^middle lobe of lung$/, 'Poumon droit, lobe moyen'], [/^lower lobe of lung$/, 'Poumon, lobe inférieur'],
  [/^trachea$/, 'Trachée'], [/^bronchus$/, 'Bronches'], [/^larynx$/, 'Larynx'], [/^diaphragm$/, 'Diaphragme'],
  [/^esophagus$/, 'Œsophage'], [/^stomach$/, 'Estomac'], [/^duodenum$/, 'Duodénum'], [/^jejunum$/, 'Jéjunum (intestin grêle)'], [/^ileum$/, 'Iléon (intestin grêle)'],
  [/^colon/, 'Côlon (gros intestin)'], [/^cecum$/, 'Cæcum'], [/^rectum$/, 'Rectum'], [/^appendix$/, 'Appendice'], [/^liver$/, 'Foie'], [/^gallbladder$/, 'Vésicule biliaire'],
  [/^pancreas/, 'Pancréas'], [/^pancreatic duct$/, 'Canal pancréatique'], [/^spleen$/, 'Rate'], [/^kidney$/, 'Rein'], [/^ureter$/, 'Uretère'], [/^urinary bladder$/, 'Vessie'],
  [/^adrenal gland$/, 'Glande surrénale'], [/^urethra$/, 'Urètre'], [/^spinal cord$/, 'Moelle épinière'], [/^cauda equina$/, 'Queue de cheval'], [/^skin$/, 'Peau'],
  // ---- vessels
  [/^ascending aorta$/, 'Aorte ascendante'], [/^arch of aorta$/, 'Crosse de l’aorte'], [/^descending aorta$/, 'Aorte descendante'], [/^abdominal aorta$/, 'Aorte abdominale'],
  [/^thoracic aorta$/, 'Aorte thoracique'], [/^pulmonary trunk$/, 'Tronc pulmonaire'], [/^superior vena cava$/, 'Veine cave supérieure'], [/^inferior vena cava$/, 'Veine cave inférieure'],
  [/^brachiocephalic artery/, 'Tronc brachiocéphalique'], [/^common carotid artery$/, 'Artère carotide commune'], [/^subclavian artery$/, 'Artère subclavière'],
  [/^renal artery$/, 'Artère rénale'], [/^renal vein$/, 'Veine rénale'], [/^common iliac artery$/, 'Artère iliaque commune'], [/^external iliac artery$/, 'Artère iliaque externe'],
  [/^internal iliac artery$/, 'Artère iliaque interne'], [/^common iliac vein$/, 'Veine iliaque commune'], [/^external iliac vein$/, 'Veine iliaque externe'], [/^internal iliac vein$/, 'Veine iliaque interne'],
  [/^superior mesenteric artery$/, 'Artère mésentérique supérieure'], [/^inferior mesenteric artery$/, 'Artère mésentérique inférieure'], [/^superior mesenteric vein$/, 'Veine mésentérique supérieure'],
  [/^splenic artery$/, 'Artère splénique'], [/^splenic vein$/, 'Veine splénique'], [/^common hepatic artery$/, 'Artère hépatique commune'], [/^left gastric artery$/, 'Artère gastrique gauche'],
  [/^celiac trunk$/, 'Tronc cœliaque'], [/^portal vein$/, 'Veine porte'], [/^hepatic vein/, 'Veine hépatique'], [/^pulmonary vein/, 'Veine pulmonaire'], [/^pulmonary artery$/, 'Artère pulmonaire'],
  // ---- skeleton
  [/^humerus$/, 'Humérus'], [/^radius$/, 'Radius'], [/^ulna$/, 'Ulna (cubitus)'], [/^femur$/, 'Fémur'], [/^tibia$/, 'Tibia'], [/^fibula$/, 'Fibula (péroné)'], [/^patella$/, 'Patella (rotule)'],
  [/^hip bone$/, 'Os coxal (bassin)'], [/^sacrum$/, 'Sacrum'], [/^coccyx$/, 'Coccyx'], [/^clavicle$/, 'Clavicule'], [/^scapula$/, 'Scapula (omoplate)'],
  [/^body of sternum$/, 'Sternum'], [/^manubrium/, 'Manubrium du sternum'], [/^xiphoid/, 'Processus xiphoïde'], [/^costal cartilage$/, 'Cartilage costal'], [/^hyoid bone$/, 'Os hyoïde'],
  [/^calcaneus$/, 'Calcanéus'], [/^talus$/, 'Talus'], [/^navicular/, 'Os naviculaire'], [/^cuboid/, 'Os cuboïde'], [/cuneiform/, 'Os cunéiforme'], [/metatarsal/, 'Métatarsien'],
  [/phalanx of .*toe/, 'Phalange du pied'], [/metacarpal/, 'Métacarpien'], [/phalanx of .*(finger|thumb)/, 'Phalange de la main'],
  [/^scaphoid/, 'Scaphoïde'], [/^lunate/, 'Lunatum'], [/^triquetral/, 'Triquetrum'], [/^pisiform/, 'Pisiforme'], [/^trapezium/, 'Trapèze (os)'], [/^trapezoid/, 'Trapézoïde'],
  [/^capitate/, 'Capitatum'], [/^hamate/, 'Hamatum'], [/^atlas$/, 'Atlas (C1)'], [/^axis$/, 'Axis (C2)'],
  // ---- body muscles
  [/^pectoralis major/, 'Grand pectoral'], [/^pectoralis minor$/, 'Petit pectoral'], [/^deltoid/, 'Deltoïde'], [/^trapezius/, 'Trapèze'], [/^latissimus dorsi$/, 'Grand dorsal'],
  [/biceps brachii/, 'Biceps brachial'], [/triceps brachii/, 'Triceps brachial'], [/^brachialis$/, 'Brachial'], [/^brachioradialis$/, 'Brachioradial'],
  [/^rectus abdominis$/, 'Grand droit de l’abdomen'], [/^external oblique$/, 'Oblique externe'], [/^internal oblique$/, 'Oblique interne'], [/^transversus abdominis$/, 'Transverse de l’abdomen'],
  [/^serratus anterior$/, 'Dentelé antérieur'], [/^rhomboid major$/, 'Grand rhomboïde'], [/^rhomboid minor$/, 'Petit rhomboïde'], [/intercostal/, 'Muscle intercostal'],
  [/^gluteus maximus$/, 'Grand fessier'], [/^gluteus medius$/, 'Moyen fessier'], [/^gluteus minimus$/, 'Petit fessier'], [/^psoas major$/, 'Grand psoas'], [/^iliacus$/, 'Iliaque'],
  [/^rectus femoris$/, 'Droit fémoral (quadriceps)'], [/^vastus lateralis$/, 'Vaste latéral (quadriceps)'], [/^vastus medialis$/, 'Vaste médial (quadriceps)'], [/^vastus intermedius$/, 'Vaste intermédiaire (quadriceps)'],
  [/^sartorius$/, 'Sartorius'], [/^gracilis$/, 'Gracile'], [/biceps femoris/, 'Biceps fémoral (ischio-jambier)'], [/^semitendinosus$/, 'Semi-tendineux (ischio-jambier)'], [/^semimembranosus$/, 'Semi-membraneux (ischio-jambier)'],
  [/adductor/, 'Adducteur'], [/gastrocnemius/, 'Gastrocnémien (mollet)'], [/^soleus$/, 'Soléaire'], [/^tibialis anterior$/, 'Tibial antérieur'], [/calcaneal tendon/, 'Tendon calcanéen (d’Achille)'],
  [/sternocleidomastoid/, 'Sternocléidomastoïdien'], [/^platysma$/, 'Platysma'], [/^supraspinatus/, 'Supra-épineux'], [/^infraspinatus/, 'Infra-épineux'], [/^teres major$/, 'Grand rond'], [/^teres minor$/, 'Petit rond'],
  [/^subscapularis$/, 'Subscapulaire'], [/erector spinae|longissimus|iliocostalis|spinalis/, 'Muscle érecteur du rachis'], [/^tensor fasciae latae$/, 'Tenseur du fascia lata'],
  [/flexor/, 'Muscle fléchisseur'], [/extensor/, 'Muscle extenseur'],
];

const TOOTH: Record<string, string> = { 'central secondary incisor': 'Incisive centrale', 'lateral secondary incisor': 'Incisive latérale',
  'secondary canine': 'Canine', 'first secondary premolar': 'Première prémolaire', 'second secondary premolar': 'Deuxième prémolaire',
  'first secondary molar': 'Première molaire', 'second secondary molar': 'Deuxième molaire' };

const ORD = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];
export function frenchName(raw: string): string {
  let n = raw.replace(/_/g, ' ').replace(/, nsn$/, '').trim();
  const vt = n.match(/^(\w+) (cervical|thoracic|lumbar) vertebra$/);
  if (vt) return `Vertèbre ${({ cervical: 'cervicale', thoracic: 'thoracique', lumbar: 'lombaire' } as Record<string, string>)[vt[2]]} ${({ cervical: 'C', thoracic: 'T', lumbar: 'L' } as Record<string, string>)[vt[2]]}${ORD.indexOf(vt[1]) + 1}`;
  const rb = n.match(/^(right|left) (\w+) rib$/);
  if (rb) return `${ORD.indexOf(rb[2]) + 1}${ORD.indexOf(rb[2]) === 0 ? 're' : 'e'} côte · ${rb[1] === 'right' ? 'droite' : 'gauche'}`;
  let side = '';
  const sm = n.match(/\b(right|left)\b/);
  if (sm) { side = sm[1] === 'right' ? 'droit' : 'gauche'; n = n.replace(/\b(right|left) /, '').replace(/ of (right|left) /, ' of '); }
  const t = n.match(/^(upper|lower) (.+) tooth$/);
  if (t) {
    const kind = TOOTH[t[2]] ?? t[2];
    return `${kind} ${t[1] === 'upper' ? 'supérieure' : 'inférieure'}${side ? ' · ' + (side === 'droit' ? 'droite' : 'gauche') : ''}`;
  }
  for (const [re, fr] of BASE) if (re.test(n)) return side ? `${fr} · ${side}` : fr;
  return raw.replace(/_/g, ' ');
}

export function systemOf(tone: string): string {
  return ({ bone: 'Squelette', tooth: 'Dent', muscle: 'Muscle', brain: 'Encéphale', cereb: 'Encéphale', deep: 'Structure profonde', eye: 'Œil', nerve: 'Voie optique',
    outline: 'Contour', skin: 'Peau', heart: 'Cœur', artery: 'Artère', vein: 'Veine', lung: 'Appareil respiratoire', gut: 'Appareil digestif',
    liver: 'Organe abdominal', kidney: 'Appareil urinaire', nerveB: 'Système nerveux', brainB: 'Encéphale' } as Record<string, string>)[tone] ?? 'Structure';
}

const NOTES: [RegExp, string][] = [
  [/wall of heart/, 'Le cœur bat environ 100 000 fois par jour. Au repos, il éjecte 70 mL de sang à chaque battement, soit 5 litres par minute ; à l’effort, jusqu’à 20.'],
  [/mitral valve|tricuspid valve|pulmonary valve|aortic valve/, 'Les valves empêchent le sang de refluer. Leur fermeture produit les bruits du cœur : « toum-ta ».'],
  [/papillary/, 'Ces piliers musculaires tendent les cordages des valves pour qu’elles ne se retournent pas pendant la contraction.'],
  [/coronary|cardiac vein/, 'Les vaisseaux coronaires nourrissent le muscle cardiaque lui-même. Leur obstruction provoque l’infarctus.'],
  [/aorta/, 'L’aorte, la plus grosse artère (2,5 cm de diamètre), reçoit tout le sang éjecté par le ventricule gauche. L’onde de pouls la parcourt à 5–10 m/s.'],
  [/vena cava/, 'Les veines caves ramènent au cœur droit tout le sang pauvre en oxygène du corps.'],
  [/artery/, 'Les artères transportent le sang du cœur vers les organes, sous pression : c’est ce qu’on mesure avec la tension artérielle.'],
  [/vein/, 'Les veines ramènent le sang vers le cœur, à basse pression, aidées par les valvules et la contraction des muscles.'],
  [/lung/, 'Environ 300 millions d’alvéoles, soit près de 70 m² d’échange : l’oxygène passe dans le sang, le gaz carbonique en sort.'],
  [/trachea|bronch/, 'Les voies aériennes conduisent l’air jusqu’aux alvéoles ; leur paroi de cils et de mucus piège les poussières.'],
  [/diaphragm/, 'Le principal muscle de la respiration : en se contractant, il descend et aspire l’air dans les poumons.'],
  [/esophagus/, 'Tube de 25 cm qui pousse les aliments vers l’estomac par des vagues de contraction (péristaltisme).'],
  [/stomach/, 'L’estomac brasse les aliments avec un acide puissant (pH 1 à 2) et commence la digestion des protéines.'],
  [/duodenum|jejunum|ileum/, 'L’intestin grêle, environ 6 mètres, absorbe la plupart des nutriments grâce à ses villosités.'],
  [/colon|cecum|rectum/, 'Le gros intestin réabsorbe l’eau et abrite des milliards de bactéries utiles (le microbiote).'],
  [/appendix/, 'Petit diverticule du cæcum, réservoir possible de bactéries intestinales.'],
  [/liver/, 'Le foie, plus grosse glande du corps (1,5 kg), filtre le sang, stocke l’énergie, fabrique la bile et neutralise de nombreux toxiques.'],
  [/gallbladder/, 'Elle stocke la bile produite par le foie et la libère pendant les repas pour digérer les graisses.'],
  [/pancreas|pancreatic/, 'Le pancréas produit des enzymes digestives et des hormones comme l’insuline, qui régule le sucre dans le sang.'],
  [/spleen/, 'La rate filtre le sang, recycle les globules rouges usés et participe à l’immunité.'],
  [/kidney/, 'Chaque jour, les reins filtrent environ 180 litres de plasma et n’en gardent qu’1,5 litre sous forme d’urine.'],
  [/ureter/, 'Les uretères conduisent l’urine des reins à la vessie par des contractions régulières.'],
  [/bladder/, 'La vessie stocke l’urine ; l’envie d’uriner apparaît vers 250 à 400 mL.'],
  [/adrenal/, 'Les surrénales sécrètent l’adrénaline et le cortisol, hormones de l’effort et du stress.'],
  [/spinal cord|cauda/, 'La moelle épinière transmet les ordres du cerveau aux muscles et remonte les sensations, à plus de 100 m/s pour les fibres les plus rapides.'],
  [/femur/, 'Le fémur est l’os le plus long et le plus solide du corps : il supporte plusieurs fois le poids du corps à chaque pas.'],
  [/rib|sternum|costal/, 'La cage thoracique protège le cœur et les poumons et s’ouvre à chaque inspiration.'],
  [/vertebra|atlas|axis|sacrum|coccyx/, 'La colonne vertébrale porte le tronc et protège la moelle épinière dans son canal.'],
  [/hip bone/, 'Le bassin transmet le poids du tronc aux jambes et protège les organes du petit bassin.'],
  [/humerus|radius|ulna|tibia|fibula|patella|clavicle|scapula/, 'Les os des membres servent de leviers aux muscles ; ils se renouvellent en permanence.'],
  [/quadriceps|rectus femoris|vastus/, 'Le quadriceps étend le genou : c’est lui qui travaille quand on monte un escalier.'],
  [/gluteus maximus/, 'Le muscle le plus volumineux du corps : il redresse le bassin et propulse à la course.'],
  [/gastrocnemius|soleus|calcaneal/, 'Les muscles du mollet lèvent le talon ; ils renvoient aussi le sang veineux vers le cœur (« pompe du mollet »).'],
  [/pectoralis/, 'Le grand pectoral rapproche et fait tourner le bras vers l’intérieur.'],
  [/rectus abdominis|oblique|transversus/, 'Les abdominaux maintiennent les organes, fléchissent le tronc et aident à expirer avec force.'],
  [/intercostal/, 'Les intercostaux soulèvent les côtes pendant l’inspiration.'],
  [/biceps brachii/, 'Le biceps fléchit le coude et tourne l’avant-bras paume vers le haut.'],
  [/deltoid/, 'Le deltoïde lève le bras sur le côté, devant et derrière.'],

  [/frontal bone/, 'Forme le front et le toit des orbites. Il protège les lobes frontaux.'],
  [/parietal bone/, 'Deux os pairs qui forment le sommet et les côtés de la voûte du crâne.'],
  [/occipital bone/, 'Arrière et base du crâne. Le trou occipital laisse passer la moelle épinière.'],
  [/temporal bone/, 'Côté du crâne. Il abrite l’oreille moyenne et interne et s’articule avec la mandibule.'],
  [/sphenoid/, 'Os central de la base du crâne, en forme de papillon. Il porte la selle turcique, logement de l’hypophyse.'],
  [/ethmoid/, 'Os léger entre les orbites. Il sépare les fosses nasales de la cavité crânienne.'],
  [/zygomatic bone/, 'L’os de la pommette. Il forme une partie du rebord de l’orbite.'],
  [/maxilla/, 'Mâchoire supérieure. Elle porte les dents du haut et forme le plancher des orbites.'],
  [/mandible/, 'Mâchoire inférieure, seul os mobile du crâne. Elle pivote au niveau des condyles.'],
  [/nasal bone/, 'Deux petits os qui forment l’arête du nez.'],
  [/tooth/, 'Les dents définitives d’un adulte : 32 au total, dont les dents de sagesse (absentes de ce modèle).'],
  [/precentral/, 'Cortex moteur primaire : il commande les mouvements volontaires.'],
  [/postcentral/, 'Cortex somatosensoriel : il reçoit le toucher, la douleur et la position du corps.'],
  [/superior frontal|middle frontal/, 'Lobe frontal : planification, décision, mémoire de travail, contrôle du comportement.'],
  [/temporal gyrus/, 'Lobe temporal : audition, langage, reconnaissance des objets et des visages.'],
  [/occipital lobe/, 'Lobe occipital : traitement de la vision.'],
  [/supramarginal|angular|parietal lobule/, 'Lobe pariétal : intégration sensorielle, espace, lecture et calcul.'],
  [/cingulate/, 'Gyrus cingulaire : émotions, attention et motivation.'],
  [/insula/, 'Insula : perception des sensations internes, goût, émotions.'],
  [/cerebellum/, 'Cervelet : coordination, équilibre et apprentissage des gestes.'],
  [/pons/, 'Pont : relais entre le cerveau et le cervelet ; participe à la respiration et au sommeil.'],
  [/medulla/, 'Bulbe rachidien : contrôle automatique du rythme cardiaque et de la respiration.'],
  [/midbrain|peduncle/, 'Mésencéphale : réflexes visuels et auditifs, mouvements des yeux.'],
  [/thalamus/, 'Thalamus : relais central de presque toutes les informations sensorielles vers le cortex.'],
  [/hippocampus/, 'Hippocampe : formation des souvenirs et orientation dans l’espace.'],
  [/amygdala/, 'Amygdale : détection de la menace et mémoire émotionnelle.'],
  [/caudate|putamen/, 'Noyaux gris centraux : sélection et automatisation des mouvements.'],
  [/corpus callosum/, 'Corps calleux : faisceau de 200 millions de fibres qui relie les deux hémisphères.'],
  [/ventricle|aqueduct/, 'Cavités remplies de liquide cérébrospinal, qui amortit et nourrit l’encéphale.'],
  [/white matter/, 'Substance blanche : les câbles (axones myélinisés) qui relient les régions du cerveau.'],
  [/eyeball/, 'Globe oculaire : environ 24 mm de diamètre ; la rétine convertit la lumière en signal nerveux.'],
  [/optic/, 'Voie optique : transmet l’image de la rétine au cerveau ; les fibres se croisent au chiasma.'],
  [/masseter/, 'Masséter : le muscle le plus puissant de la mastication. Il ferme la mâchoire.'],
  [/temporalis/, 'Muscle temporal : ferme et recule la mâchoire. Il se sent sur la tempe quand on serre les dents.'],
  [/frontalis/, 'Muscle frontal : lève les sourcils et plisse le front.'],
  [/orbicularis oculi/, 'Ferme les paupières, pour cligner comme pour serrer les yeux.'],
  [/orbicularis oris/, 'Muscle circulaire des lèvres : fermer la bouche, siffler, embrasser.'],
  [/zygomaticus major/, 'Tire le coin de la bouche vers le haut et l’extérieur : le muscle du sourire.'],
  [/buccinator/, 'Muscle de la joue : garde les aliments entre les dents, souffle.'],
  [/depressor anguli/, 'Abaisse le coin de la bouche : l’expression de la tristesse.'],
  [/mentalis/, 'Relève et plisse la peau du menton ; avance la lèvre inférieure.'],
];
export function noteFor(raw: string): string {
  const n = raw.replace(/_/g, ' ');
  for (const [re, t] of NOTES) if (re.test(n)) return t;
  return '';
}
