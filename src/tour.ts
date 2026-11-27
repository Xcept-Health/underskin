import type { Activity, Cut } from './settings';

export interface TourStep {
  title: string;
  text: string;
  target: [number, number, number];   // look-at point (model frame, cm)
  camera: [number, number, number];   // camera position
  depth: number;                      // peeled layers
  cut: Cut; cutPos: number;
  ms: number;                         // step duration
  activity?: Activity;                // body tour: activity level for this step
}

/** Head tour: from the skin down to the brainstem. */
export const TOUR: TourStep[] = [
  { title: 'La tête', depth: 0, cut: 'none', cutPos: 0, target: [0, 1.5, -4], camera: [20, 5, 40], ms: 9000,
    text: 'Voici une tête humaine reconstruite à partir d’un vrai jeu de données anatomiques. Nous allons y entrer, couche après couche.' },
  { title: 'Les muscles', depth: 1, cut: 'none', cutPos: 0, target: [0, -1.5, 2.5], camera: [16, -1, 26], ms: 10000,
    text: 'Sous la peau, une quarantaine de muscles donnent vie au visage. Le masséter, sur la mâchoire, est le plus puissant de tous.' },
  { title: 'Le crâne', depth: 2, cut: 'none', cutPos: 0, target: [0, 2, -1], camera: [-22, 7, 26], ms: 10000,
    text: 'Puis le crâne : vingt-deux os soudés entre eux. Seule la mandibule reste mobile, articulée juste devant l’oreille.' },
  { title: 'L’encéphale', depth: 3, cut: 'none', cutPos: 0, target: [0, 4.5, -5], camera: [-24, 16, 10], ms: 10000,
    text: 'Sous la voûte, l’encéphale. Environ quatre-vingt-six milliards de neurones, plissés en circonvolutions pour tenir dans le crâne.' },
  { title: 'Coupe médiane', depth: 3, cut: 'sagittal', cutPos: 0, target: [0, 3, -6], camera: [32, 5, -3], ms: 11000,
    text: 'Coupons-le en deux. Au centre, le corps calleux relie les deux hémisphères. En arrière et en bas, le cervelet coordonne nos gestes.' },
  { title: 'Au cœur', depth: 4, cut: 'none', cutPos: 0, target: [0, 3.2, -5.5], camera: [15, 9, 11], ms: 11000,
    text: 'Au plus profond : le thalamus, relais de nos sens, l’hippocampe, qui fabrique les souvenirs, et les ventricules remplis de liquide.' },
  { title: 'Le tronc cérébral', depth: 4, cut: 'none', cutPos: 0, target: [0, -0.5, -7.4], camera: [18, 1, 3], ms: 10000,
    text: 'Enfin, le tronc cérébral. Il relie le cerveau à la moelle épinière et règle, sans que tu y penses, ta respiration et ton cœur.' },
];

/** Body tour: circulation, breathing, digestion, kidneys, nerves, then exercise. */
export const TOUR_BODY: TourStep[] = [
  { title: 'Le corps humain', depth: 0, cut: 'none', cutPos: 0, target: [0, 92, 8], camera: [110, 120, 260], ms: 9000, activity: 'rest',
    text: 'Voici un corps humain complet, reconstruit pièce par pièce : plus de huit cents structures. Retirons la peau, puis les muscles.' },
  { title: 'Le cœur', depth: 3.6, cut: 'none', cutPos: 0, target: [1, 123.5, 12], camera: [34, 133, 72], ms: 11000, activity: 'rest',
    text: 'Au centre, le cœur. Les oreillettes se contractent d’abord, puis les ventricules. Soixante-dix fois par minute, il pompe cinq litres de sang.' },
  { title: 'L’onde de pouls', depth: 4, cut: 'none', cutPos: 0, target: [0, 108, 9], camera: [-70, 118, 150], ms: 11000, activity: 'rest',
    text: 'À chaque battement, une onde de pression part de l’aorte et file vers les organes. C’est elle que tu sens quand tu prends ton pouls. En bleu, le sang revient par les veines.' },
  { title: 'La respiration', depth: 3, cut: 'none', cutPos: 0, target: [0, 120, 10], camera: [58, 126, 92], ms: 11000, activity: 'rest',
    text: 'Le diaphragme descend, les côtes s’écartent, les poumons se remplissent. Environ un demi-litre d’air à chaque inspiration, quatorze fois par minute.' },
  { title: 'La digestion', depth: 3, cut: 'none', cutPos: 0, target: [0, 102, 12], camera: [-48, 104, 92], ms: 11000, activity: 'rest',
    text: 'Plus bas, l’estomac, le foie et six mètres d’intestin grêle. Des vagues de contraction, le péristaltisme, font avancer les aliments.' },
  { title: 'Les reins', depth: 3, cut: 'none', cutPos: 0, target: [0, 104, 6], camera: [42, 110, -78], ms: 10000, activity: 'rest',
    text: 'Vus de dos, les reins. Chaque jour, ils filtrent environ cent quatre-vingts litres de plasma et n’en gardent qu’un litre et demi d’urine.' },
  { title: 'Le système nerveux', depth: 4, cut: 'none', cutPos: 0, target: [0, 132, 6], camera: [-72, 142, 44], ms: 11000, activity: 'rest',
    text: 'Le cerveau commande, la moelle épinière transmet. Les influx descendent jusqu’aux muscles en quelques millisecondes.' },
  { title: 'À l’effort', depth: 3.6, cut: 'none', cutPos: 0, target: [1, 122, 12], camera: [40, 130, 82], ms: 14000, activity: 'run',
    text: 'Et si tu cours ? Le cœur accélère jusqu’à cent soixante battements, la respiration triple, et le débit de sang dépasse quinze litres par minute.' },
];
