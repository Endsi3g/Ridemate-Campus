export function getOpenApiSpec(serverUrl = 'http://localhost:3000') {
  return {
    openapi: '3.1.0',
    info: {
      title: 'RideMate Campus CSSDA API',
      version: '1.1.0',
      description:
        'API REST unifiée RideMate Campus — CSSDA (Next.js App Router + PostgreSQL/Drizzle). Réseau scolaire fermé (@cssda.gouv.qc.ca / @ele.cssda.gouv.qc.ca), sessions HttpOnly + Bearer HMAC, réservations et suite conducteur.',
    },
    servers: [{ url: serverUrl }],
    components: {
      securitySchemes: {
        cookieAuth: {
          type: 'apiKey',
          in: 'cookie',
          name: 'rm_session',
          description: 'Cookie HttpOnly SameSite=Lax déposé par /api/auth/login ou /api/auth/school-verify.',
        },
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          description:
            'Jeton HMAC applicatif (rm_...) retourné par /api/auth/login ou /api/auth/school-verify.',
        },
      },
    },
    paths: {
      '/api/health': {
        get: {
          summary: 'Vérifie la santé du backend et de PostgreSQL',
          responses: {
            '200': { description: 'Backend sain (ou mode mock actif)' },
            '503': { description: 'Base de données indisponible' },
          },
        },
      },
      '/api/openapi.json': {
        get: {
          summary: 'Retourne la spécification OpenAPI 3.1',
          responses: { '200': { description: 'Spécification OpenAPI JSON' } },
        },
      },
      '/api/auth/login': {
        post: {
          summary: 'Connexion unifiée CSSDA (email/OTP ou compte pilote dev)',
          responses: {
            '200': { description: '{ token, user, blockedUsers } ou { ok, codeSent }' },
            '403': { description: 'cssda_domain_required ou oauth_provider_disabled' },
          },
        },
      },
      '/api/auth/school-verify': {
        post: {
          summary: 'Vérification courriel OTP CSSDA (pilot, request, confirm)',
          responses: {
            '200': { description: 'Succès' },
            '403': { description: 'cssda_domain_required' },
            '429': { description: 'too_many_attempts' },
          },
        },
      },
      '/api/auth/logout': {
        post: {
          summary: 'Révoque tokenVersion et efface le cookie HttpOnly rm_session',
          security: [{ cookieAuth: [] }, { bearerAuth: [] }],
          responses: { '200': { description: '{ signedOut: true }' } },
        },
      },
      '/api/auth/me': {
        get: {
          summary: 'Profil connecté, écoles CSSDA et utilisateurs bloqués',
          security: [{ cookieAuth: [] }, { bearerAuth: [] }],
          responses: { '200': { description: '{ user, schools, blockedUsers }' }, '401': { description: 'Non authentifié' } },
        },
        patch: {
          summary: 'Met à jour le profil, véhicule et préférences Loi 25',
          security: [{ cookieAuth: [] }, { bearerAuth: [] }],
          responses: { '200': { description: '{ user }' }, '401': { description: 'Non authentifié' } },
        },
        delete: {
          summary: 'Suppression et anonymisation transactionnelle Loi 25 du compte',
          security: [{ cookieAuth: [] }, { bearerAuth: [] }],
          responses: { '200': { description: '{ deleted: true }' }, '401': { description: 'Non authentifié' } },
        },
      },
      '/api/auth/me/export': {
        get: {
          summary: 'Export JSON complet des données personnelles (Loi 25 Québec)',
          security: [{ cookieAuth: [] }, { bearerAuth: [] }],
          responses: { '200': { description: 'Archive JSON téléchargeable' } },
        },
      },
      '/api/offers': {
        get: {
          summary: 'Liste les offres CSSDA (membres authentifiés) ou personnelles (mine=1)',
          security: [{ cookieAuth: [] }, { bearerAuth: [] }],
          parameters: [
            { name: 'departure', in: 'query', schema: { type: 'string' } },
            { name: 'destination', in: 'query', schema: { type: 'string' } },
            { name: 'date', in: 'query', schema: { type: 'string' } },
            { name: 'sameSchool', in: 'query', schema: { type: 'string' } },
            { name: 'schoolId', in: 'query', schema: { type: 'integer' } },
            { name: 'minSeats', in: 'query', schema: { type: 'integer' } },
            { name: 'cursor', in: 'query', schema: { type: 'integer' } },
            { name: 'limit', in: 'query', schema: { type: 'integer' } },
            { name: 'mine', in: 'query', schema: { type: 'string' } },
          ],
          responses: { '200': { description: '{ offers, nextCursor, hasMore }' }, '401': { description: 'Non authentifié' } },
        },
        post: {
          summary: 'Crée une ou plusieurs offres (récurrence & aller-retour supportés)',
          security: [{ cookieAuth: [] }, { bearerAuth: [] }],
          responses: { '201': { description: '{ offers, offer }' } },
        },
      },
      '/api/offers/{id}': {
        get: {
          summary: 'Détail d’une offre CSSDA',
          security: [{ cookieAuth: [] }, { bearerAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: { '200': { description: '{ offer }' }, '404': { description: 'Introuvable' } },
        },
        patch: {
          summary: 'Modifie une offre, ajuste les places (seatDelta) ou marque complétée',
          security: [{ cookieAuth: [] }, { bearerAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: { '200': { description: '{ offer }' } },
        },
        delete: {
          summary: 'Supprime une offre et annule les réservations actives',
          security: [{ cookieAuth: [] }, { bearerAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: { '200': { description: '{ deleted: true }' } },
        },
      },
      '/api/offers/{id}/reserve': {
        get: {
          summary: 'Vérifie la réservation active du passager sur l’offre (table bookings)',
          security: [{ cookieAuth: [] }, { bearerAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: { '200': { description: '{ reserved, reservation }' } },
        },
        post: {
          summary: 'Réserve des places sur une offre (adaptateur vers bookings)',
          security: [{ cookieAuth: [] }, { bearerAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: { '201': { description: '{ reserved: true, reservation, booking, seatsRemaining, offerStatus }' } },
        },
        delete: {
          summary: 'Annule la réservation active sur cette offre',
          security: [{ cookieAuth: [] }, { bearerAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: { '200': { description: '{ reserved: false, cancelled: true, seatsRemaining, offerStatus }' } },
        },
      },
      '/api/bookings': {
        get: {
          summary: 'Liste les réservations de l’utilisateur',
          security: [{ cookieAuth: [] }, { bearerAuth: [] }],
          responses: { '200': { description: '{ bookings }' } },
        },
        post: {
          summary: 'Crée une demande structurée de place',
          security: [{ cookieAuth: [] }, { bearerAuth: [] }],
          responses: { '201': { description: '{ booking, conversationId }' } },
        },
      },
      '/api/bookings/{id}': {
        patch: {
          summary: 'Effectue une transition sur une réservation (accept, decline, cancel, complete)',
          security: [{ cookieAuth: [] }, { bearerAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: { '200': { description: '{ booking, offer }' } },
        },
      },
      '/api/favorites': {
        get: { summary: 'Liste les trajets favoris', security: [{ cookieAuth: [] }, { bearerAuth: [] }], responses: { '200': { description: '{ favoriteIds, offers }' } } },
        post: { summary: 'Ajoute ou bascule (action: toggle) un favori', security: [{ cookieAuth: [] }, { bearerAuth: [] }], responses: { '200': { description: '{ saved, offerId }' } } },
        delete: { summary: 'Retire un favori (?offerId=...)', security: [{ cookieAuth: [] }, { bearerAuth: [] }], responses: { '200': { description: '{ saved: false, offerId }' } } },
      },
      '/api/conversations': {
        get: { summary: 'Liste les conversations avec compteur non lu et réservation', security: [{ cookieAuth: [] }, { bearerAuth: [] }], responses: { '200': { description: '{ conversations, nextCursor, hasMore }' } } },
        post: { summary: 'Démarre une conversation liée à une offre', security: [{ cookieAuth: [] }, { bearerAuth: [] }], responses: { '201': { description: '{ conversationId }' }, '403': { description: 'messages_disabled_by_user ou utilisateur bloqué' } } },
      },
      '/api/conversations/{id}/messages': {
        get: { summary: 'Charge les messages d’une conversation', security: [{ cookieAuth: [] }, { bearerAuth: [] }], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }], responses: { '200': { description: '{ isBlocked, messages }' } } },
        post: { summary: 'Envoie un message texte', security: [{ cookieAuth: [] }, { bearerAuth: [] }], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }], responses: { '201': { description: '{ message }' } } },
      },
      '/api/conversations/{id}/read': {
        post: { summary: 'Marque une conversation comme lue', security: [{ cookieAuth: [] }, { bearerAuth: [] }], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }], responses: { '200': { description: '{ readAt }' } } },
      },
      '/api/blocks': {
        get: { summary: 'Liste les utilisateurs bloqués', security: [{ cookieAuth: [] }, { bearerAuth: [] }], responses: { '200': { description: '{ blockedUsers }' } } },
        post: { summary: 'Bloque un utilisateur', security: [{ cookieAuth: [] }, { bearerAuth: [] }], responses: { '201': { description: '{ blocked: true, blockedId }' } } },
        delete: { summary: 'Débloque un utilisateur (?blockedId=...)', security: [{ cookieAuth: [] }, { bearerAuth: [] }], responses: { '200': { description: '{ unblocked: true, blockedId }' } } },
      },
      '/api/reports': {
        get: { summary: 'Liste les signalements (admin uniquement)', security: [{ cookieAuth: [] }, { bearerAuth: [] }], responses: { '200': { description: '{ reports }' } } },
        post: { summary: 'Crée un signalement (offer, message, user)', security: [{ cookieAuth: [] }, { bearerAuth: [] }], responses: { '201': { description: '{ caseRef, caseReference, report }' } } },
        patch: { summary: 'Met à jour le statut d’un signalement (admin uniquement)', security: [{ cookieAuth: [] }, { bearerAuth: [] }], responses: { '200': { description: '{ report }' } } },
      },
      '/api/schools': {
        get: {
          summary: 'Liste les 20 établissements CSSDA regroupés par catégorie',
          parameters: [
            { name: 'category', in: 'query', schema: { type: 'string' } },
            { name: 'locale', in: 'query', schema: { type: 'string', enum: ['fr', 'en'] } },
          ],
          responses: { '200': { description: '{ schools, categories }' } },
        },
        post: {
          summary: 'Désactivé (répertoire fermé aux établissements CSSDA)',
          security: [{ cookieAuth: [] }, { bearerAuth: [] }],
          responses: { '403': { description: 'school_creation_disabled' } },
        },
      },
      '/api/schools/verify': {
        post: {
          summary: 'Recherche parmi les établissements CSSDA enregistrés (ajout externe désactivé)',
          responses: { '200': { description: '{ candidates: [], existingMatches, usedGooglePlaces: false }' }, '403': { description: 'school_creation_disabled' } },
        },
      },
      '/api/routes': {
        get: {
          summary: 'Calcule un itinéraire routier OSRM par coordonnées (authentifié)',
          security: [{ cookieAuth: [] }, { bearerAuth: [] }],
          responses: { '200': { description: '{ route }' }, '401': { description: 'Non authentifié' } },
        },
      },
      '/api/routes/plan': {
        post: {
          summary: 'Calcule un itinéraire par libellés ou coordonnées (authentifié)',
          security: [{ cookieAuth: [] }, { bearerAuth: [] }],
          responses: { '200': { description: '{ route }' }, '401': { description: 'Non authentifié' } },
        },
      },
      '/api/drivers/{id}': {
        get: { summary: 'Profil public conducteur & avis vérifiés', security: [{ cookieAuth: [] }, { bearerAuth: [] }], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }], responses: { '200': { description: '{ driver }' } } },
      },
      '/api/drivers/{id}/reviews': {
        post: { summary: 'Publie un avis vérifié sur un conducteur après trajet complété', security: [{ cookieAuth: [] }, { bearerAuth: [] }], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }], responses: { '201': { description: '{ review }' } } },
      },
      '/api/corridor-alerts': {
        get: { summary: 'Liste les alertes de corridor du membre', security: [{ cookieAuth: [] }, { bearerAuth: [] }], responses: { '200': { description: '{ alerts }' } } },
        post: { summary: 'Crée une alerte de corridor', security: [{ cookieAuth: [] }, { bearerAuth: [] }], responses: { '201': { description: '{ alert }' } } },
      },
      '/api/nurturing': {
        get: { summary: 'Retourne la séquence d’accueil CSSDA', responses: { '200': { description: '{ enrolled, sequence }' } } },
        post: { summary: 'Inscrit un courriel CSSDA à la séquence d’accueil', responses: { '201': { description: '{ enrolled: true, sequence }' }, '403': { description: 'cssda_domain_required' } } },
      },
      '/api/realtime/offers': {
        post: { summary: 'Scelle la requête Neon Realtime pour les offres ouvertes', security: [{ cookieAuth: [] }, { bearerAuth: [] }], responses: { '200': { description: '{ ok, url, sealed }' }, '503': { description: 'realtime_unconfigured' } } },
      },
      '/api/realtime/conversations/{id}': {
        post: { summary: 'Scelle la requête Neon Realtime des messages d’une conversation', security: [{ cookieAuth: [] }, { bearerAuth: [] }], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }], responses: { '200': { description: '{ ok, url, sealed }' }, '403': { description: 'forbidden' }, '503': { description: 'realtime_unconfigured' } } },
      },
      '/api/storage/uploads': {
        post: { summary: 'Téléverse une image avatar, bannière ou trajet (S3 ou disque local N0C)', security: [{ cookieAuth: [] }, { bearerAuth: [] }], responses: { '201': { description: '{ ok, driver, key, url }' }, '401': { description: 'unauthorized' } } },
        get: { summary: 'Résout ou sert une image stockée (?key=...&raw=1)', security: [{ cookieAuth: [] }, { bearerAuth: [] }], responses: { '200': { description: 'Image ou URL signée' } } },
        delete: { summary: 'Supprime une image appartenant au membre connecté', security: [{ cookieAuth: [] }, { bearerAuth: [] }], responses: { '200': { description: '{ ok, deleted: true }' } } },
      },
      '/api/admin/maintenance': {
        post: { summary: 'Expire les trajets/réservations passés et purge les OTP expirés (admin ou CRON_SECRET)', security: [{ cookieAuth: [] }, { bearerAuth: [] }], responses: { '200': { description: '{ ok, expiredOffers, expiredBookings, expiredWaitlist, clearedOtps }' }, '401': { description: 'unauthorized' }, '403': { description: 'forbidden' } } },
      },
    },
  };
}
