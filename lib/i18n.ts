import type { Locale, OfferStatus, ReportReason } from './ridemate-rules';

export interface Translations {
  brand: string;
  tagline: string;
  nav: {
    offers: string;
    favorites: string;
    myOffers: string;
    messages: string;
    profile: string;
    postOffer: string;
    signIn: string;
  };
  hero: {
    kicker: string;
    title: string;
    subtitle: string;
    primaryCta: string;
    secondaryCta: string;
    googleCta: string;
    schoolEmailCta: string;
    pilotCta: string;
    browseGuestCta: string;
    trust1Title: string;
    trust1Desc: string;
    trust2Title: string;
    trust2Desc: string;
    trust3Title: string;
    trust3Desc: string;
  };
  auth: {
    title: string;
    subtitle: string;
    googleButton: string;
    orSchoolEmail: string;
    emailLabel: string;
    emailPlaceholder: string;
    firstNameLabel: string;
    firstNamePlaceholder: string;
    schoolLabel: string;
    sendCodeButton: string;
    codeLabel: string;
    codePlaceholder: string;
    verifyButton: string;
    backButton: string;
    allowedDomainsNote: string;
    previewCodeNotice: string;
    invalidDomainError: string;
    invalidCodeError: string;
    pilotQuickLabel: string;
    signOut: string;
    verifiedBadge: string;
  };
  offers: {
    heading: string;
    subheading: string;
    filterDeparture: string;
    filterDestination: string;
    filterDate: string;
    clearFilters: string;
    viewList: string;
    viewMap: string;
    seatsLabel: (n: number) => string;
    emptyTitle: string;
    emptyBody: string;
    emptyCta: string;
    costSharingNotice: string;
    safetyNotice: string;
    viewDetails: string;
    contactDriver: string;
    ownOfferNote: string;
    signInToContact: string;
    departureLabel: string;
    destinationLabel: string;
    dateTimeLabel: string;
    driverLabel: string;
    notesLabel: string;
    noNotes: string;
    backToList: string;
    reportOffer: string;
    blockDriver: string;
    privacyProtectedNote: string;
    saveFavorite: string;
    removeFavorite: string;
    savedLabel: string;
    status: Record<OfferStatus, string>;
  };
  favorites: {
    heading: string;
    subheading: string;
    emptyTitle: string;
    emptyBody: string;
    emptyCta: string;
    savedToast: string;
    removedToast: string;
    signInToSave: string;
    countLabel: (n: number) => string;
  };
  publish: {
    heading: string;
    editHeading: string;
    subheading: string;
    departureLabel: string;
    departurePlaceholder: string;
    destinationLabel: string;
    destinationPlaceholder: string;
    campusQuickPick: string;
    dateLabel: string;
    timeLabel: string;
    seatsLabel: string;
    descriptionLabel: string;
    descriptionPlaceholder: string;
    charsRemaining: (n: number) => string;
    costSharingBanner: string;
    submitButton: string;
    saveChangesButton: string;
    cancelButton: string;
    errors: Record<string, string>;
  };
  myOffers: {
    heading: string;
    subheading: string;
    emptyTitle: string;
    emptyBody: string;
    markFull: string;
    reopenOffer: string;
    editOffer: string;
    deleteOffer: string;
    deleteConfirmTitle: string;
    deleteConfirmBody: string;
    confirmDelete: string;
    cancel: string;
  };
  messages: {
    heading: string;
    subheading: string;
    emptyTitle: string;
    emptyBody: string;
    selectConversation: string;
    composePlaceholder: string;
    sendButton: string;
    emailNotifiedHint: string;
    reportMessage: string;
    blockPerson: string;
    blockedNotice: string;
    rateLimitError: string;
    starterHint: string;
    linkedRide: string;
    backToInbox: string;
  };
  report: {
    titleOffer: string;
    titleMessage: string;
    subtitle: string;
    reasonLabel: string;
    detailsLabel: string;
    detailsPlaceholder: string;
    submitButton: string;
    cancelButton: string;
    successMessage: string;
    reasons: Record<ReportReason, string>;
  };
  profile: {
    heading: string;
    subheading: string;
    firstNameLabel: string;
    schoolLabel: string;
    emailLabel: string;
    languageLabel: string;
    saveButton: string;
    savedMessage: string;
    blockedSectionTitle: string;
    blockedEmpty: string;
    unblockButton: string;
    moderationTitle: string;
    moderationSubtitle: string;
    moderationEmpty: string;
    markReviewed: string;
    markResolved: string;
    dangerZoneTitle: string;
    dangerZoneDesc: string;
    deleteAccountButton: string;
    deleteConfirmTitle: string;
    deleteConfirmDesc: string;
    confirmDeleteAccount: string;
  };
  grounding: {
    meetingSpotsTitle: string;
    meetingSpotsSubtitle: string;
    meetingSpotsButton: string;
    meetingSpotsLoading: string;
    campusInfoTitle: string;
    campusInfoSubtitle: string;
    campusInfoTransitBtn: string;
    campusInfoRulesBtn: string;
    campusInfoLoading: string;
    sourcesLabel: string;
    mapsLinksLabel: string;
  };
  legal: {
    termsLink: string;
    privacyLink: string;
    termsTitle: string;
    privacyTitle: string;
    backToApp: string;
  };
  common: {
    loading: string;
    errorGeneric: string;
    close: string;
    confirm: string;
    cancel: string;
  };
}

export const DICTIONARY: Record<Locale, Translations> = {
  fr: {
    brand: 'RideMate Campus',
    tagline: 'Covoiturage simple, sûr et gratuit entre étudiants du même campus.',
    nav: {
      offers: 'Offres',
      favorites: 'Favoris',
      myOffers: 'Mes offres',
      messages: 'Messages',
      profile: 'Profil',
      postOffer: 'Publier une offre',
      signIn: 'Connexion',
    },
    hero: {
      kicker: 'Pilote campus · Québec',
      title: 'Partagez vos trajets entre étudiants du même campus.',
      subtitle:
        'Publiez vos places libres ou trouvez un trajet vers l’école en quelques secondes. Mise en relation gratuite entre comptes scolaires vérifiés — sans commission ni paiement dans l’application.',
      primaryCta: 'Accéder aux offres',
      secondaryCta: 'Publier une offre',
      googleCta: 'Continuer avec Google',
      schoolEmailCta: 'Connexion par courriel scolaire',
      pilotCta: 'Tester avec le compte étudiant pilote',
      browseGuestCta: 'Consulter les offres sans compte',
      trust1Title: 'Courriel scolaire vérifié',
      trust1Desc:
        'Seuls les domaines d’établissements autorisés peuvent contacter un conducteur ou publier un trajet.',
      trust2Title: 'Partage de frais, sans profit',
      trust2Desc:
        'Aucun frais de service ni paiement en ligne. Vous vous entendez directement par messagerie.',
      trust3Title: 'Vie privée & sécurité',
      trust3Desc:
        'Votre courriel reste masqué. Signalement modéré en moins de 24 h et blocage immédiat.',
    },
    auth: {
      title: 'Connexion au campus',
      subtitle:
        'Vérifiez votre courriel scolaire pour publier des trajets et écrire aux conducteurs.',
      googleButton: 'Continuer avec Google (Firebase Auth)',
      orSchoolEmail: 'ou avec votre courriel scolaire',
      emailLabel: 'Courriel scolaire',
      emailPlaceholder: 'prenom.nom@umontreal.ca',
      firstNameLabel: 'Prénom',
      firstNamePlaceholder: 'Ex. Camille',
      schoolLabel: 'Établissement',
      sendCodeButton: 'Recevoir le code de vérification',
      codeLabel: 'Code à 6 chiffres',
      codePlaceholder: '123456',
      verifyButton: 'Vérifier et entrer',
      backButton: 'Modifier le courriel',
      allowedDomainsNote:
        'Domaines autorisés : umontreal.ca, polymtl.ca, hec.ca, concordia.ca, mcgill.ca, uqam.ca, ulaval.ca, etsmtl.net.',
      previewCodeNotice: 'Mode pilote — code de vérification envoyé :',
      invalidDomainError:
        'Seuls les courriels de domaines scolaires autorisés peuvent s’inscrire.',
      invalidCodeError: 'Code invalide ou expiré. Vérifiez les 6 chiffres.',
      pilotQuickLabel: 'Accès rapide pilote (Alex · Université de Montréal)',
      signOut: 'Déconnexion',
      verifiedBadge: 'Compte scolaire vérifié',
    },
    offers: {
      heading: 'Trajets disponibles',
      subheading:
        'Triés par heure de départ. Les trajets expirés sont retirés automatiquement.',
      filterDeparture: 'Départ (ex. Longueuil, Laval)',
      filterDestination: 'Destination (ex. UdeM, HEC)',
      filterDate: 'Date',
      clearFilters: 'Réinitialiser',
      viewList: 'Liste',
      viewMap: 'Carte',
      seatsLabel: (n) => (n > 1 ? `${n} places` : '1 place'),
      emptyTitle: 'Aucune offre ne correspond à vos critères',
      emptyBody:
        'Essayez d’élargir vos filtres ou publiez votre propre trajet pour aider d’autres étudiants.',
      emptyCta: 'Publier une offre',
      costSharingNotice:
        'Le covoiturage sert uniquement à partager les frais du trajet, sans faire de profit. Entendez-vous librement par message.',
      safetyNotice:
        'Conseil de sécurité : donnez-vous rendez-vous dans un lieu public du campus et partagez votre trajet avec un proche.',
      viewDetails: 'Voir le trajet',
      contactDriver: 'Contacter',
      ownOfferNote: 'Vous êtes l’auteur de cette offre.',
      signInToContact: 'Se connecter pour contacter',
      departureLabel: 'Départ',
      destinationLabel: 'Destination',
      dateTimeLabel: 'Date et heure (24 h)',
      driverLabel: 'Conducteur',
      notesLabel: 'Précisions du conducteur',
      noNotes: 'Aucune précision supplémentaire.',
      backToList: 'Retour aux offres',
      reportOffer: 'Signaler cette offre',
      blockDriver: 'Bloquer cette personne',
      privacyProtectedNote:
        'Votre courriel et celui du conducteur ne sont jamais affichés publiquement.',
      saveFavorite: 'Sauvegarder',
      removeFavorite: 'Retirer des favoris',
      savedLabel: 'Sauvegardé',
      status: {
        open: 'Ouverte',
        full: 'Complète',
        expired: 'Expirée',
        deleted: 'Supprimée',
      },
    },
    favorites: {
      heading: 'Offres sauvegardées',
      subheading:
        'Retrouvez rapidement vos trajets favoris pour contacter le conducteur au bon moment.',
      emptyTitle: 'Aucun trajet sauvegardé pour le moment',
      emptyBody:
        'Cliquez sur l’icône de favori sur une offre pour la garder sous la main ici.',
      emptyCta: 'Parcourir les offres',
      savedToast: 'Offre ajoutée à vos favoris.',
      removedToast: 'Offre retirée de vos favoris.',
      signInToSave:
        'Connectez-vous avec votre courriel scolaire pour sauvegarder vos offres favorites.',
      countLabel: (n) =>
        n > 1 ? `${n} offres sauvegardées` : '1 offre sauvegardée',
    },
    publish: {
      heading: 'Publier une offre de trajet',
      editHeading: 'Modifier mon offre',
      subheading:
        'Indiquez votre point de départ, votre campus de destination et vos places libres.',
      departureLabel: 'Point de départ',
      departurePlaceholder: 'Ex. Métro Longueuil, Station Montmorency…',
      destinationLabel: 'Destination',
      destinationPlaceholder: 'Ex. Pavillon Roger-Gaudry — UdeM…',
      campusQuickPick: 'Lieux fréquents du campus',
      dateLabel: 'Date du départ',
      timeLabel: 'Heure de départ (format 24 h)',
      seatsLabel: 'Places disponibles (1 à 6)',
      descriptionLabel: 'Description facultative',
      descriptionPlaceholder:
        'Point de rencontre précis, espace pour sac à dos, flexibilité horaire…',
      charsRemaining: (n) => `${n} caractères restants`,
      costSharingBanner:
        'Rappel : RideMate Campus ne gère ni tarif ni paiement. Le covoiturage vise le partage des frais, sans but lucratif.',
      submitButton: 'Publier le trajet',
      saveChangesButton: 'Enregistrer les modifications',
      cancelButton: 'Annuler',
      errors: {
        departure_required: 'Veuillez indiquer un lieu de départ (minimum 2 caractères).',
        destination_required: 'Veuillez indiquer une destination (minimum 2 caractères).',
        same_as_departure: 'La destination doit être différente du départ.',
        invalid_datetime: 'Veuillez choisir une date et une heure valides.',
        must_be_future: 'La date et l’heure de départ doivent être dans le futur.',
        invalid_seats: 'Choisissez entre 1 et 6 places disponibles.',
        description_too_long: 'La description ne peut pas dépasser 500 caractères.',
      },
    },
    myOffers: {
      heading: 'Mes offres publiées',
      subheading:
        'Modifiez vos trajets, marquez-les « Complète » lorsque la voiture est pleine ou supprimez-les.',
      emptyTitle: 'Vous n’avez pas encore publié d’offre',
      emptyBody: 'Proposez vos places libres sur votre prochain trajet vers le campus.',
      markFull: 'Marquer complète',
      reopenOffer: 'Rouvrir l’offre',
      editOffer: 'Modifier',
      deleteOffer: 'Supprimer',
      deleteConfirmTitle: 'Supprimer cette offre ?',
      deleteConfirmBody:
        'L’offre sera retirée de la liste publique immédiatement.',
      confirmDelete: 'Supprimer définitivement',
      cancel: 'Annuler',
    },
    messages: {
      heading: 'Messages',
      subheading:
        'Discutez directement avec les étudiants sans partager votre courriel ni votre téléphone.',
      emptyTitle: 'Aucune conversation pour le moment',
      emptyBody:
        'Ouvrez une offre qui correspond à votre horaire et cliquez sur « Contacter » pour démarrer une discussion.',
      selectConversation: 'Sélectionnez une conversation',
      composePlaceholder: 'Écrivez votre message…',
      sendButton: 'Envoyer',
      emailNotifiedHint: 'Notification par courriel envoyée',
      reportMessage: 'Signaler ce message',
      blockPerson: 'Bloquer cette personne',
      blockedNotice:
        'Cette conversation est bloquée. Aucun nouveau message ne peut être envoyé.',
      rateLimitError:
        'Limite atteinte : maximum 5 nouvelles conversations par heure pour prévenir le spam.',
      starterHint:
        'Message prérempli — personnalisez-le avant d’envoyer votre demande.',
      linkedRide: 'Trajet concerné',
      backToInbox: 'Retour aux conversations',
    },
    report: {
      titleOffer: 'Signaler une offre',
      titleMessage: 'Signaler un message',
      subtitle:
        'Votre signalement est transmis à l’équipe de modération RideMate (traitement humain en moins de 24 h).',
      reasonLabel: 'Motif du signalement',
      detailsLabel: 'Détails supplémentaires (facultatif)',
      detailsPlaceholder: 'Expliquez brièvement le problème constaté…',
      submitButton: 'Envoyer le signalement',
      cancelButton: 'Annuler',
      successMessage:
        'Signalement enregistré. Notre équipe le traitera en moins de 24 heures.',
      reasons: {
        unsafe_behavior: 'Comportement dangereux ou suspect',
        commercial_profit: 'Demande de profit / activité commerciale',
        spam_or_fake: 'Spam ou fausse offre',
        harassment: 'Harcèlement ou propos inappropriés',
        inaccurate_info: 'Informations erronées sur le trajet',
        other: 'Autre motif',
      },
    },
    profile: {
      heading: 'Profil et paramètres',
      subheading:
        'Collecte minimale conforme à la Loi 25 : seuls votre prénom et votre établissement sont visibles.',
      firstNameLabel: 'Prénom',
      schoolLabel: 'École / Campus',
      emailLabel: 'Courriel scolaire (privé)',
      languageLabel: 'Langue de l’interface',
      saveButton: 'Enregistrer le profil',
      savedMessage: 'Profil mis à jour.',
      blockedSectionTitle: 'Personnes bloquées',
      blockedEmpty: 'Vous n’avez bloqué aucun utilisateur.',
      unblockButton: 'Débloquer',
      moderationTitle: 'File de modération (Admin)',
      moderationSubtitle:
        'Journal des signalements — objectif de traitement humain sous 24 heures.',
      moderationEmpty: 'Aucun signalement actif.',
      markReviewed: 'En cours',
      markResolved: 'Résolu',
      dangerZoneTitle: 'Suppression du compte et des données (Loi 25)',
      dangerZoneDesc:
        'Conformément à la Loi 25 (Québec), vous pouvez demander la suppression complète de votre compte, de vos offres et de vos données personnelles à tout moment.',
      deleteAccountButton: 'Supprimer mon compte et mes données',
      deleteConfirmTitle: 'Confirmer la suppression du compte ?',
      deleteConfirmDesc:
        'Cette action est irréversible. Vos offres actives seront supprimées et vos données personnelles seront effacées.',
      confirmDeleteAccount: 'Oui, supprimer mon compte',
    },
    grounding: {
      meetingSpotsTitle: 'Points de rencontre publics suggérés',
      meetingSpotsSubtitle:
        'Trouvez des lieux publics bien éclairés à proximité grâce aux données Google Maps.',
      meetingSpotsButton: 'Suggérer des points de rencontre',
      meetingSpotsLoading: 'Recherche de lieux publics sécuritaires…',
      campusInfoTitle: 'Infos trajet et règles Québec',
      campusInfoSubtitle:
        'Consultez les infos locales à jour (circulation, transport ou règles SAAQ) via Google Search.',
      campusInfoTransitBtn: 'Conditions du secteur',
      campusInfoRulesBtn: 'Règles covoiturage Québec',
      campusInfoLoading: 'Vérification des informations à jour…',
      sourcesLabel: 'Sources vérifiées',
      mapsLinksLabel: 'Lieux sur Google Maps',
    },
    legal: {
      termsLink: 'Conditions d’utilisation',
      privacyLink: 'Confidentialité (Loi 25)',
      termsTitle: 'Conditions d’utilisation — RideMate Campus',
      privacyTitle: 'Politique de confidentialité — Conformité Loi 25 (Québec)',
      backToApp: 'Retour à l’application',
    },
    common: {
      loading: 'Chargement…',
      errorGeneric: 'Une erreur est survenue. Veuillez réessayer.',
      close: 'Fermer',
      confirm: 'Confirmer',
      cancel: 'Annuler',
    },
  },
  en: {
    brand: 'RideMate Campus',
    tagline: 'Simple, safe, and free carpooling between students at the same campus.',
    nav: {
      offers: 'Rides',
      favorites: 'Saved',
      myOffers: 'My Rides',
      messages: 'Messages',
      profile: 'Profile',
      postOffer: 'Post a Ride',
      signIn: 'Sign in',
    },
    hero: {
      kicker: 'Campus Pilot · Quebec',
      title: 'Share rides with students heading to the same campus.',
      subtitle:
        'Post empty seats or find a ride to school in seconds. Free peer-to-peer matching for verified school accounts — no booking fees or in-app payments.',
      primaryCta: 'Browse Rides',
      secondaryCta: 'Post a Ride',
      googleCta: 'Continue with Google',
      schoolEmailCta: 'Sign in with school email',
      pilotCta: 'Try with Pilot Student Account',
      browseGuestCta: 'Browse rides without an account',
      trust1Title: 'Verified school email',
      trust1Desc:
        'Only authorized campus email domains can post rides or message drivers.',
      trust2Title: 'Cost-sharing, non-profit',
      trust2Desc:
        'No service fees or in-app payments. Drivers and passengers agree directly via chat.',
      trust3Title: 'Privacy & safety first',
      trust3Desc:
        'Your email stays private. Human moderation within 24 hours and instant user blocking.',
    },
    auth: {
      title: 'Campus Sign-In',
      subtitle:
        'Verify your school email address to post rides and contact other students.',
      googleButton: 'Continue with Google (Firebase Auth)',
      orSchoolEmail: 'or use your school email',
      emailLabel: 'School email',
      emailPlaceholder: 'first.last@umontreal.ca',
      firstNameLabel: 'First name',
      firstNamePlaceholder: 'e.g. Camille',
      schoolLabel: 'School / Campus',
      sendCodeButton: 'Send verification code',
      codeLabel: '6-digit verification code',
      codePlaceholder: '123456',
      verifyButton: 'Verify & continue',
      backButton: 'Change email',
      allowedDomainsNote:
        'Authorized domains: umontreal.ca, polymtl.ca, hec.ca, concordia.ca, mcgill.ca, uqam.ca, ulaval.ca, etsmtl.net.',
      previewCodeNotice: 'Pilot mode — verification code generated:',
      invalidDomainError:
        'Only authorized school email domains are allowed to register.',
      invalidCodeError: 'Invalid or expired code. Check the 6 digits.',
      pilotQuickLabel: 'Quick pilot access (Alex · Université de Montréal)',
      signOut: 'Sign out',
      verifiedBadge: 'Verified campus account',
    },
    offers: {
      heading: 'Available Rides',
      subheading:
        'Sorted by departure time. Past rides automatically expire after departure.',
      filterDeparture: 'Departure (e.g. Longueuil, Laval)',
      filterDestination: 'Destination (e.g. UdeM, HEC)',
      filterDate: 'Date',
      clearFilters: 'Reset',
      viewList: 'List',
      viewMap: 'Map',
      seatsLabel: (n) => (n > 1 ? `${n} seats` : '1 seat'),
      emptyTitle: 'No rides match your filters',
      emptyBody:
        'Try widening your search filters or post your own ride to help fellow students.',
      emptyCta: 'Post a Ride',
      costSharingNotice:
        'Carpooling is strictly for sharing travel expenses without profit. Agree on details directly by message.',
      safetyNotice:
        'Safety reminder: meet in a public campus area and share your trip details with a trusted friend or family member.',
      viewDetails: 'View ride',
      contactDriver: 'Contact',
      ownOfferNote: 'You posted this ride.',
      signInToContact: 'Sign in to contact',
      departureLabel: 'Departure',
      destinationLabel: 'Destination',
      dateTimeLabel: 'Date & time (24h)',
      driverLabel: 'Driver',
      notesLabel: 'Driver notes',
      noNotes: 'No additional notes.',
      backToList: 'Back to rides',
      reportOffer: 'Report ride',
      blockDriver: 'Block person',
      privacyProtectedNote:
        'Neither your email nor the driver’s email or phone number is ever shown publicly.',
      saveFavorite: 'Save ride',
      removeFavorite: 'Remove from saved',
      savedLabel: 'Saved',
      status: {
        open: 'Open',
        full: 'Full',
        expired: 'Expired',
        deleted: 'Deleted',
      },
    },
    favorites: {
      heading: 'Saved Rides',
      subheading:
        'Quickly find the carpooling offers you bookmarked to contact the driver later.',
      emptyTitle: 'No saved rides yet',
      emptyBody:
        'Tap the bookmark button on any ride offer to keep it handy right here.',
      emptyCta: 'Browse Rides',
      savedToast: 'Ride saved to your favorites.',
      removedToast: 'Ride removed from your favorites.',
      signInToSave: 'Sign in with your school email to save rides.',
      countLabel: (n) => (n > 1 ? `${n} saved rides` : '1 saved ride'),
    },
    publish: {
      heading: 'Post a Ride Offer',
      editHeading: 'Edit My Ride Offer',
      subheading:
        'Enter your departure point, campus destination, departure time, and available seats.',
      departureLabel: 'Departure point',
      departurePlaceholder: 'e.g. Longueuil Metro, Montmorency Station…',
      destinationLabel: 'Destination',
      destinationPlaceholder: 'e.g. Roger-Gaudry Pavilion — UdeM…',
      campusQuickPick: 'Popular campus stops',
      dateLabel: 'Departure date',
      timeLabel: 'Departure time (24h format)',
      seatsLabel: 'Available seats (1 to 6)',
      descriptionLabel: 'Optional description',
      descriptionPlaceholder:
        'Exact meeting spot, trunk space for backpacks, schedule flexibility…',
      charsRemaining: (n) => `${n} characters left`,
      costSharingBanner:
        'Reminder: RideMate Campus handles no pricing or payments. Carpooling is strictly non-profit cost sharing.',
      submitButton: 'Publish Ride',
      saveChangesButton: 'Save Changes',
      cancelButton: 'Cancel',
      errors: {
        departure_required: 'Please enter a departure point (at least 2 characters).',
        destination_required: 'Please enter a destination (at least 2 characters).',
        same_as_departure: 'Destination must be different from departure.',
        invalid_datetime: 'Please select a valid date and time.',
        must_be_future: 'Departure date and time must be in the future.',
        invalid_seats: 'Choose between 1 and 6 available seats.',
        description_too_long: 'Description cannot exceed 500 characters.',
      },
    },
    myOffers: {
      heading: 'My Posted Rides',
      subheading:
        'Update details, mark rides as Full once seats are taken, or delete them.',
      emptyTitle: 'You haven’t posted any rides yet',
      emptyBody: 'Share your empty seats on your next commute to campus.',
      markFull: 'Mark Full',
      reopenOffer: 'Reopen Ride',
      editOffer: 'Edit',
      deleteOffer: 'Delete',
      deleteConfirmTitle: 'Delete this ride offer?',
      deleteConfirmBody:
        'This offer will be removed from the public feed immediately.',
      confirmDelete: 'Delete permanently',
      cancel: 'Cancel',
    },
    messages: {
      heading: 'Messages',
      subheading:
        'Coordinate pickup details directly without exposing your email or phone number.',
      emptyTitle: 'No conversations yet',
      emptyBody:
        'Open a ride that fits your schedule and click “Contact” to start a conversation.',
      selectConversation: 'Select a conversation',
      composePlaceholder: 'Write your message…',
      sendButton: 'Send',
      emailNotifiedHint: 'Email notification sent',
      reportMessage: 'Report message',
      blockPerson: 'Block person',
      blockedNotice:
        'This conversation is blocked. No new messages can be sent.',
      rateLimitError:
        'Rate limit reached: maximum 5 new conversations per hour to prevent spam.',
      starterHint:
        'Prefilled starter message — edit freely before sending.',
      linkedRide: 'Linked ride',
      backToInbox: 'Back to inbox',
    },
    report: {
      titleOffer: 'Report a Ride Offer',
      titleMessage: 'Report a Message',
      subtitle:
        'Your report is logged for the RideMate Campus moderation team (human review under 24 hours).',
      reasonLabel: 'Reason for report',
      detailsLabel: 'Additional details (optional)',
      detailsPlaceholder: 'Briefly describe the issue…',
      submitButton: 'Submit Report',
      cancelButton: 'Cancel',
      successMessage:
        'Report submitted. Our moderation team will review it within 24 hours.',
      reasons: {
        unsafe_behavior: 'Unsafe or suspicious behavior',
        commercial_profit: 'Commercial / for-profit pricing request',
        spam_or_fake: 'Spam or fake ride listing',
        harassment: 'Harassment or inappropriate language',
        inaccurate_info: 'Inaccurate ride information',
        other: 'Other reason',
      },
    },
    profile: {
      heading: 'Profile & Settings',
      subheading:
        'Minimal data collection compliant with Quebec Law 25: only your first name and school are visible.',
      firstNameLabel: 'First name',
      schoolLabel: 'School / Campus',
      emailLabel: 'School email (private)',
      languageLabel: 'Interface language',
      saveButton: 'Save Profile',
      savedMessage: 'Profile updated.',
      blockedSectionTitle: 'Blocked users',
      blockedEmpty: 'You have not blocked anyone.',
      unblockButton: 'Unblock',
      moderationTitle: 'Moderation Queue (Admin)',
      moderationSubtitle:
        'Report log — target human resolution under 24 hours.',
      moderationEmpty: 'No active reports.',
      markReviewed: 'Reviewing',
      markResolved: 'Resolved',
      dangerZoneTitle: 'Delete Account & Data (Law 25)',
      dangerZoneDesc:
        'Under Quebec Law 25 and Canadian privacy laws, you can permanently delete your account, active ride listings, and personal data on demand.',
      deleteAccountButton: 'Delete my account and data',
      deleteConfirmTitle: 'Confirm account deletion?',
      deleteConfirmDesc:
        'This action cannot be undone. Your active rides will be removed and your personal profile erased.',
      confirmDeleteAccount: 'Yes, delete my account',
    },
    grounding: {
      meetingSpotsTitle: 'Suggested Public Meeting Spots',
      meetingSpotsSubtitle:
        'Find well-lit, public campus or transit meeting areas nearby using Google Maps data.',
      meetingSpotsButton: 'Suggest Safe Meeting Spots',
      meetingSpotsLoading: 'Finding safe public meeting points…',
      campusInfoTitle: 'Commute Advisories & Quebec Rules',
      campusInfoSubtitle:
        'Check live local transit/roadwork updates or SAAQ carpooling cost-sharing rules via Google Search.',
      campusInfoTransitBtn: 'Area commute info',
      campusInfoRulesBtn: 'Quebec carpool rules',
      campusInfoLoading: 'Checking up-to-date information…',
      sourcesLabel: 'Verified web sources',
      mapsLinksLabel: 'Places on Google Maps',
    },
    legal: {
      termsLink: 'Terms of Use',
      privacyLink: 'Privacy Policy (Law 25)',
      termsTitle: 'Terms of Use — RideMate Campus',
      privacyTitle: 'Privacy Policy — Quebec Law 25 Compliance',
      backToApp: 'Back to app',
    },
    common: {
      loading: 'Loading…',
      errorGeneric: 'Something went wrong. Please try again.',
      close: 'Close',
      confirm: 'Confirm',
      cancel: 'Cancel',
    },
  },
};

export function formatRideDate(iso: string, locale: Locale): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return new Intl.DateTimeFormat(locale === 'fr' ? 'fr-CA' : 'en-CA', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(dt);
}

export function formatRideTime24(iso: string, locale: Locale): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return locale === 'fr' ? `${hh} h ${mm}` : `${hh}:${mm}`;
}
