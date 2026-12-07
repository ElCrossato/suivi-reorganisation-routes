// Structure des phases et tâches de réorganisation (Facteur – Urbain),
// tirée de la documentation NRO (phases A à G).

export interface SubDef {
  code: string;
  title: string;
}
export interface TaskDef {
  code: string;
  title: string;
  /** Tâche du Chef Optimisation des itinéraires */
  chef?: boolean;
  /** Tâche conditionnelle (« si requis », « au besoin ») */
  conditional?: boolean;
  subs?: SubDef[];
}
export interface PhaseDef {
  key: string;
  name: string;
  /** La phase G est un suivi et ne compte pas dans le pourcentage */
  followUp?: boolean;
  tasks: TaskDef[];
}

const s = (code: string, title: string): SubDef => ({ code, title });

export const PHASES: PhaseDef[] = [
  {
    key: "A",
    name: "Pré-préparation",
    tasks: [
      {
        code: "A0",
        title: "À propos de la documentation NRO",
        subs: [
          s("A0.i", "Accéder aux logiciels et plateformes numériques"),
          s("A0.ii", "Fiche rapide d’information"),
          s("A0.iii", "Définition des types de réorganisation"),
          s("A0.iv", "Planification de réorganisation avec PDIRU et changements de date"),
        ],
      },
      { code: "A1", title: "Le Chef Optimisation des itinéraires communique avec le dépôt", chef: true },
      {
        code: "A2",
        title: "Participer à la réunion de lancement",
        subs: [s("A2.a", "Commander la carte des points chauds")],
      },
      { code: "A3", title: "Rassembler l’information pour la stratégie de réorganisation" },
      { code: "A4", title: "Le Chef Optimisation des itinéraires avise le STTP", chef: true },
      { code: "A5", title: "Rationaliser les BLP" },
      { code: "A6", title: "Identifier les problèmes de chaînes" },
      {
        code: "A7",
        title: "Établir des relations professionnelles avec les superviseurs des dépôts et les facteurs",
        subs: [s("A7.i", "À propos de l’option Liv. en boucle au GIA")],
      },
      { code: "A8", title: "Audit de l’état de préparation du dépôt" },
    ],
  },
  {
    key: "B",
    name: "Préparation",
    tasks: [
      {
        code: "B1",
        title: "Mettre à jour le réseau GeoRoute",
        subs: [
          s("B1.0", "Encadrer OLL pour effectuer des chronométrages de COP ou de ramassage client"),
          s("B1.1", "Identifier les Code-P et demander les amendements au réseau au besoin"),
          s("B1.2", "Résoudre les discordances de distance de rue"),
          s("B1.3", "Commander les trousses de véhicule personnel si requis"),
          s("B1.4", "Transfert de tâches CSP ou SUF si requis"),
          s("B1.5", "Compléter les chronométrages de transport si requis"),
          s("B1.6", "Saisir les informations relatives aux autobus si requis"),
          s("B1.7", "Valider les ramassages clients planifiés"),
          s("B1.8", "Déterminer comment les secteurs de nouvelle croissance seront gérés"),
          s("B1.9", "Examiner le Résumé des préoccupations et des risques liés à un itinéraire du dépôt"),
          s("B1.10", "Mettre à jour la carte des points chauds"),
          s("B1.11.a", "Scénario de planification — Valider la version du scénario"),
          s("B1.11.b", "Scénario — Résoudre les messages de validation et de correction"),
          s("B1.11.c", "Scénario — Rétablir les paramètres de chaque liste"),
          s("B1.11.d", "Scénario — Réinitialiser les routes de tri"),
          s("B1.11.e", "Scénario — Valider les dépôts, COP et EPR"),
          s("B1.11.f", "Scénario — Valider les BPCOM"),
          s("B1.11.g", "Scénario — Valider les modes de livraison"),
          s("B1.11.h", "Scénario — Finaliser les ramassages clients planifiés"),
          s("B1.11.i", "Scénario — Valider les BLP (incluant les levées de COP)"),
          s("B1.11.j", "Scénario — Valider les demandes de relais si requis"),
          s("B1.11.k", "Scénario — Valider les demandes de service"),
          s("B1.11.l", "Scénario — Vérifier les segments de rue"),
          s("B1.11.m", "Scénario — Réinitialiser les assistances au tri si applicable"),
          s("B1.11.n", "Scénario — Vérifier les codes avec un mesurage direct"),
          s("B1.12", "Élaborer une stratégie de réorganisation"),
        ],
      },
      {
        code: "B2",
        title: "Sectionnement de casier",
        subs: [
          s("B2.1", "Installer des applications/logiciels et mettre à jour les paramètres"),
          s("B2.2.a", "Préparer GIA et AMMV — Réinitialiser les cartes 072"),
          s("B2.2.b", "Préparer GIA et AMMV — Initier le dépôt dans AMMV et demander accès"),
          s("B2.2.c", "Préparer GIA et AMMV — Définir les séparations de casier par défaut"),
          s("B2.3.a", "Analyser les directs"),
          s("B2.3.b", "Analyser les profils de courrier exclusif (PCE)"),
          s("B2.4.a", "Sectionner — Convertir les directs en PDR commercial si requis"),
          s("B2.4.b", "Sectionner — Comparer GIA aux bandes de casier"),
          s("B2.4.c", "Sectionner — Réinitialiser la séquence de tri si requis"),
          s("B2.4.d", "Sectionner — Identifier les bandes de casier"),
          s("B2.4.e", "Sectionner — Envoyer les changements vers AMMV"),
          s("B2.4.f", "Sectionner — Vérifier la séquence des cartes dans AMMV, geler la route et commenter"),
          s("B2.4.g", "Sectionner — Remettre les PDR commerciaux en direct si requis"),
          s("B2.5", "Déterminer les types de casiers si requis"),
        ],
      },
      {
        code: "B3",
        title: "Se préparer à la mesure de volume",
        subs: [
          s("B3.0", "Déterminer l’effectif pour une mesure de volume (chef)"),
          s("B3.1", "Commander fournitures et balances"),
          s("B3.2", "Déterminer comment le courrier séquencé sera traité"),
          s("B3.3", "Planifier la mesure des colis SUF si requis"),
          s("B3.4", "Déterminer comment les ACA seront comptés"),
          s("B3.5", "Assister à la première réunion d’examen de stratégie et de qualité"),
          s("B3.6.a", "Semaine précédente — Calibrer les balances"),
          s("B3.6.b", "Semaine précédente — Préparer les feuilles de pesée"),
          s("B3.6.c", "Semaine précédente — Créer des comptes visiteurs (commis et observateur syndical)"),
          s("B3.6.d", "Semaine précédente — Assigner des itinéraires aux autres Agents"),
          s("B3.6.e", "Semaine précédente — Planifier compteurs de volume et autres Agents"),
          s("B3.6.f", "Semaine précédente — Prospection pour véhicule privé en cours si applicable"),
          s("B3.6.g", "Semaine précédente — Rencontrer le Chef du dépôt"),
          s("B3.6.h", "Semaine précédente — Effectuer la politique de plancher clair"),
          s("B3.6.i", "Semaine précédente — Mettre à jour AMMV et désactiver la mise à jour automatique"),
          s("B3.6.j", "Semaine précédente — Préparer les feuilles de signature"),
          s("B3.7", "Rencontrer les facteurs"),
          s("B3.8", "Former les compteurs de volume"),
          s("B3.9", "Identifier la densité des cartes ACA si nécessaire"),
        ],
      },
    ],
  },
  {
    key: "C",
    name: "Mesure de volume",
    tasks: [
      {
        code: "C1",
        title: "Rencontrer quotidiennement les autres agentes et agents",
        subs: [s("C1.a", "Discussion d’équipe"), s("C1.b", "Contingences")],
      },
      { code: "C2", title: "Mettre à jour la densité de la carte de ACA au besoin", conditional: true },
      { code: "C3", title: "Vérifier les casiers chaque jour" },
      {
        code: "C4",
        title: "Générer le rapport 511",
        subs: [s("C4.a", "Générer les fichiers PDF et ZIP"), s("C4.b", "Importer dans l’Outil Mesure de Volume")],
      },
      { code: "C5", title: "Saisir les données sur les ERMP dans AMMV" },
      {
        code: "C6",
        title: "Superviser les commis à la mesure de volume",
        subs: [
          s("C6.a", "Veiller à ce que le facteur ait traité les exceptions"),
          s("C6.b", "Attribuer un itinéraire à un commis"),
          s("C6.c", "Valider les données téléchargées et retirer l’attribution"),
          s("C6.d", "Surveiller et ajuster pour le lendemain"),
        ],
      },
      {
        code: "C7",
        title: "Saisir les autres articles dans AMMV et vérifier le Sommaire de l’itinéraire d’ERMP",
        subs: [
          s("C7.a", "Saisir Info sur l’UDL (directs et ACA)"),
          s("C7.b", "Saisir Info sur l’itinéraire"),
          s("C7.c", "Passer en revue le Sommaire de l’itinéraire d’ERMP"),
          s("C7.d", "Passer en revue le Résumé de la carte 072"),
        ],
      },
      {
        code: "C8",
        title: "Saisir les poids dans AMMV",
        subs: [s("C8.a", "Saisir les poids"), s("C8.b", "Passer en revue la Vérification d’itinéraire")],
      },
      {
        code: "C9",
        title: "Travailler avec l’observateur ou l’observatrice syndical",
        subs: [s("C9.a", "Vérifier le nombre de clés vs compartiments à colis (sites de BPCOM)")],
      },
      {
        code: "C10",
        title: "Générer et analyser les rapports quotidiens",
        subs: [
          s("C10.a", "Générer le rapport de PDR des entreprises (jour 1)"),
          s("C10.b", "Générer le rapport sur les mesures d’adaptation"),
          s("C10.c", "Générer le rapport 511 à partir de VALUS et le téléverser vers Azure"),
          s("C10.d", "Télécharger les données de AMMV dans l’OMV"),
          s("C10.e", "Analyser les rapports de la série 500"),
          s("C10.f", "Générer les rapports de la série 500 pour téléverser vers Firmex"),
          s("C10.g", "Générer le rapport 512 (SR) et le téléverser vers Azure"),
        ],
      },
      { code: "C11", title: "Gérer les changements de statut d’occupation" },
      { code: "C12", title: "Gérer les commis à la mesure de volume" },
    ],
  },
  {
    key: "D",
    name: "Évaluation",
    tasks: [
      {
        code: "D1",
        title: "Débuter l’évaluation",
        subs: [
          s("D1.a", "Générer le rapport 512 (SR) et le téléverser vers Azure"),
          s("D1.b", "Passer en revue les Directs et Guichets au GIA en attente"),
          s("D1.c", "Finaliser la validation du réseau"),
        ],
      },
      { code: "D2", title: "Générer le rapport d’indice des ERMP" },
      { code: "D3", title: "Le Chef Optimisation des itinéraires demande l’IVCU (rapport 073)", chef: true },
      { code: "D4", title: "Entrer les informations des routes dans AMMV" },
      {
        code: "D5",
        title: "Entrer les informations du dépôt dans AMMV et envoyer l’évaluation",
        subs: [
          s("D5.a", "Saisir l’information sur l’écran Évaluation du dépôt"),
          s("D5.b", "Envoyer le dépôt pour évaluation"),
        ],
      },
      { code: "D6", title: "Examiner le scénario de planification" },
      {
        code: "D7",
        title: "Générer et valider les rapports",
        subs: [
          s("D7.a", "Générer le 074"),
          s("D7.b", "Valider les données (501 par rapport au 083)"),
          s("D7.c", "Générer les rapports de la série 500"),
        ],
      },
      { code: "D8", title: "Créer le Rapport de redressement des itinéraires (RRI)" },
      { code: "D9", title: "Créer le rapport des ramassages sur demande" },
      { code: "D10", title: "Finaliser la stratégie de réorganisation" },
      { code: "D11", title: "Participer à la deuxième réunion d’examen de la stratégie et de la qualité" },
    ],
  },
  {
    key: "E",
    name: "Réorganisation",
    tasks: [
      {
        code: "E1",
        title: "Initialiser le scénario de planification",
        subs: [
          s("E1.1", "Appliquer le profil de courrier et outrepasser l’occupation des nouveaux secteurs"),
          s("E1.2.a", "Passer en revue les directs conservés en tant que direct"),
          s("E1.2.b", "Convertir les directs nécessitant d’être commercial"),
          s("E1.3", "Configurer le dépôt"),
          s("E1.4", "Créer des itinéraires fictifs de BLP, ramassages clients, COP et relais (optionnel)"),
        ],
      },
      {
        code: "E2",
        title: "Créer les itinéraires",
        subs: [
          s("E2.1", "Créer de nouveaux itinéraires"),
          s("E2.2.a", "Déterminer le nombre de relais ou d’arrêts"),
          s("E2.2.b", "Routes à pied et activités complémentaires REL"),
          s("E2.2.c", "Routes de support et unités de demande REL"),
          s("E2.2.d", "Routes motorisées, arrêts et bris de boucle"),
          s("E2.3", "Collaborer avec le superviseur du dépôt pour valider les itinéraires"),
          s("E2.4", "Générer les documents pour le syndicat"),
          s("E2.5", "Fixer les itinéraires"),
          s("E2.6", "Remplir le résumé service et SST"),
          s("E2.7", "Créer les trousses d’itinéraire"),
          s("E2.8", "Revue critique des itinéraires (chef)"),
        ],
      },
      {
        code: "E3",
        title: "Finaliser la création",
        subs: [
          s("E3.1", "Régler le scénario en mode pré-production"),
          s("E3.2", "Préparer les rapports 075 et RIR"),
          s("E3.3", "Préparer le Transum, au besoin"),
          s("E3.4", "Dresser la liste des changements apportés au matériel de rue"),
          s("E3.5", "Aider à la validation de l’AMS, si requis"),
          s("E3.6", "Aider le superviseur du dépôt à mettre en œuvre les nouveaux itinéraires"),
          s("E3.7", "Commander de grandes cartes de contrôle codées"),
          s("E3.8", "Aviser le syndicat (chef)"),
          s("E3.9", "Participer à la 3e réunion d’examen de la qualité"),
          s("E3.10", "Travailler avec l’Agent responsable des CSP, si requis"),
          s("E3.11", "Mettre à jour SIMI avec les changements aux tâches SUF, si requis"),
          s("E3.12", "Générer et partager les derniers rapports"),
        ],
      },
    ],
  },
  {
    key: "F",
    name: "Post mise en œuvre",
    tasks: [
      {
        code: "F1",
        title: "Effectuer les tâches prioritaires et étiqueter le dépôt prêt pour la paie le jour de la mise en œuvre",
      },
      { code: "F2", title: "Vérifier le scénario de production" },
      { code: "F3", title: "Résoudre tout problème lié à la conception des itinéraires" },
      {
        code: "F4",
        title: "Effectuer le transfert à l’Agent responsable de la mise à jour, au besoin",
        conditional: true,
      },
      { code: "F5", title: "Effectuer une étude sur le chargement et le déchargement" },
    ],
  },
  {
    key: "G",
    name: "Mise à jour",
    followUp: true,
    tasks: [
      { code: "G1", title: "Contrôler quotidiennement les changements de ramassage client" },
      {
        code: "G2",
        title: "Appliquer les changements au ramassage client à une route facteur (LC)",
        subs: [
          s("G2.i", "Assigner, localiser et séquencer un nouveau ramassage client"),
          s("G2.ii", "Corriger et séquencer un ramassage client modifié"),
          s("G2.iii", "Désactiver un ramassage client annulé"),
        ],
      },
      {
        code: "G3",
        title: "Appliquer les changements au ramassage client à une route SUF ou CSP",
        subs: [
          s("G3.i", "Assigner un nouveau ramassage client"),
          s("G3.ii", "Corriger un ramassage client modifié"),
          s("G3.iii", "Retirer un ramassage client annulé"),
        ],
      },
      { code: "G4", title: "Étiqueter comme étant prêt pour la paie à chaque cycle de paie" },
      { code: "G5", title: "Effectuer une annexe QQ" },
      {
        code: "G6",
        title: "Gérer les demandes sans équivalence",
        subs: [
          s("G6.i", "Passer en revue le courriel quotidien"),
          s("G6.ii", "Gérer une demande sans équivalence en mode en attente"),
          s("G6.iii", "Gérer une demande sans équivalence en mode courant"),
        ],
      },
      {
        code: "G7",
        title: "Surveiller les demandes de changements émanant de OLL (incluant les BLP)",
        subs: [
          s("G7.i", "Changement à la séquence de la route"),
          s("G7.ii", "Changements aux BLP (ajout, déplacement, retrait, horaire)"),
        ],
      },
      { code: "G8", title: "Gérer une demande d’article 50" },
      { code: "G9", title: "Corriger des ramassages orphelins entre SIMI et GeoRoute" },
      { code: "G10", title: "Appliquer des profils de courrier" },
      { code: "G11", title: "Assigner et séquencer de nouveaux codes postaux" },
      { code: "G12", title: "Comprendre le rapport SPEC (allocations spéciales)" },
      { code: "G13", title: "Comprendre le rapport 071 et la ligne naturelle de marche (LNM)" },
    ],
  },
];

export const REORG_TYPES = [
  "Majeure avec mesure de volume",
  "Majeure sans mesure de volume",
  "Mise à jour (mineure)",
] as const;

/** Clé d’un élément cochable : sous-tâche (code) ou tâche sans sous-tâche (code). */
export function leafCodes(t: TaskDef): string[] {
  return t.subs && t.subs.length ? t.subs.map((x) => x.code) : [t.code];
}
