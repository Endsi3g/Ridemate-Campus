export function getOpenApiSpec(serverUrl = 'http://localhost:3000') {
  return {
    openapi: '3.1.0',
    info: {
      title: 'RideMate Campus API',
      version: '1.0.0',
      description:
        'API REST backend RideMate Campus (Next.js App Router + PostgreSQL/Drizzle). Compatible avec tout frontend externe via CORS et Bearer Token.',
    },
    servers: [{ url: serverUrl }],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          description:
            'Token HMAC applicatif (rm_...) retourné par /api/auth/login ou /api/auth/school-verify, ou Firebase ID Token.',
        },
      },
    },
    paths: {
      '/api/health': {
        get: {
          summary:
            'Vérifie la santé du backend et de PostgreSQL (latence DB, uptime, statut)',
          responses: {
            '200': {
              description:
                '{ ok, status: "healthy", db: "connected", dbLatencyMs, uptimeSeconds, timestamp }',
            },
            '503': { description: 'Base de données indisponible (status: "degraded")' },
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
          summary:
            'Connexion ou création de compte (email/OTP, Google/Apple Firebase idToken, ou pilote)',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    provider: {
                      type: 'string',
                      enum: ['email', 'google', 'apple', 'pilot'],
                    },
                    email: { type: 'string', format: 'email' },
                    code: { type: 'string' },
                    idToken: { type: 'string' },
                    firstName: { type: 'string' },
                    schoolId: { type: 'integer' },
                    commuteRole: {
                      type: 'string',
                      enum: ['driver', 'passenger', 'both'],
                    },
                    nurturingOptIn: { type: 'boolean' },
                    locale: { type: 'string', enum: ['fr', 'en'] },
                  },
                },
              },
            },
          },
          responses: {
            '200': { description: 'Retourne { token, user, blockedUsers } ou codeSent' },
            '400': { description: 'Paramètres ou code OTP invalides' },
            '401': { description: 'Token OAuth invalide' },
          },
        },
      },
      '/api/auth/school-verify': {
        post: {
          summary: 'Flux OTP historique (pilot, request, confirm)',
          responses: {
            '200': { description: 'Succès' },
            '400': { description: 'Action, courriel ou code invalide' },
          },
        },
      },
      '/api/auth/me': {
        get: {
          summary: 'Profil connecté, écoles et utilisateurs bloqués',
          security: [{ bearerAuth: [] }],
          responses: {
            '200': { description: '{ user, schools, blockedUsers }' },
            '401': { description: 'Non authentifié' },
          },
        },
        patch: {
          summary: 'Met à jour le profil utilisateur',
          security: [{ bearerAuth: [] }],
          responses: {
            '200': { description: '{ user }' },
            '400': { description: 'Données invalides' },
            '401': { description: 'Non authentifié' },
          },
        },
        delete: {
          summary: 'Suppression et anonymisation Loi 25 du compte',
          security: [{ bearerAuth: [] }],
          responses: {
            '200': { description: '{ deleted: true }' },
            '401': { description: 'Non authentifié' },
          },
        },
      },
      '/api/auth/me/export': {
        get: {
          summary: 'Export JSON des données personnelles (Loi 25 Québec)',
          security: [{ bearerAuth: [] }],
          responses: {
            '200': { description: 'Archive JSON téléchargeable des données utilisateur' },
            '401': { description: 'Non authentifié' },
          },
        },
      },
      '/api/offers': {
        get: {
          summary: 'Liste les offres publiques (paginées par curseur) ou personnelles (mine=1)',
          parameters: [
            { name: 'departure', in: 'query', schema: { type: 'string' } },
            { name: 'destination', in: 'query', schema: { type: 'string' } },
            { name: 'date', in: 'query', schema: { type: 'string' } },
            { name: 'sameSchool', in: 'query', schema: { type: 'string', enum: ['1'] } },
            { name: 'schoolId', in: 'query', schema: { type: 'integer' } },
            { name: 'minSeats', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 6 } },
            { name: 'cursor', in: 'query', schema: { type: 'integer' } },
            { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 50 } },
            { name: 'mine', in: 'query', schema: { type: 'string', enum: ['1'] } },
          ],
          responses: { '200': { description: '{ offers, nextCursor, hasMore }' } },
        },
        post: {
          summary: 'Publie une nouvelle offre de covoiturage',
          security: [{ bearerAuth: [] }],
          responses: {
            '201': { description: '{ offer }' },
            '400': { description: 'Validation échouée' },
            '401': { description: 'Non authentifié' },
          },
        },
      },
      '/api/offers/{id}': {
        get: {
          summary: 'Détail d’une offre',
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'integer' } },
          ],
          responses: {
            '200': { description: '{ offer }' },
            '404': { description: 'Offre introuvable' },
          },
        },
        patch: {
          summary: 'Modifie une offre ou son statut (open/full)',
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'integer' } },
          ],
          responses: {
            '200': { description: '{ offer }' },
            '403': { description: 'Interdit' },
          },
        },
        delete: {
          summary: 'Supprime (soft-delete) une offre',
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'integer' } },
          ],
          responses: { '200': { description: '{ deleted: true }' } },
        },
      },
      '/api/offers/{id}/reserve': {
        get: {
          summary: 'Vérifie si l’utilisateur a réservé une place sur cette offre',
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'integer' } },
          ],
          responses: { '200': { description: '{ reserved, reservation }' } },
        },
        post: {
          summary: 'Réserve une ou plusieurs places et décrémente atomiquement le trajet',
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'integer' } },
          ],
          responses: {
            '201': { description: '{ reserved: true, seatsRemaining, offerStatus }' },
            '409': { description: 'Plus assez de places disponibles' },
          },
        },
        delete: {
          summary: 'Annule sa réservation et libère les places',
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'integer' } },
          ],
          responses: { '200': { description: '{ cancelled: true, seatsRemaining, offerStatus }' } },
        },
      },
      '/api/favorites': {
        get: {
          summary: 'Liste les offres favorites triées',
          security: [{ bearerAuth: [] }],
          responses: { '200': { description: '{ favoriteIds, offers }' } },
        },
        post: {
          summary: 'Ajoute (ou bascule avec action=toggle) une offre aux favoris',
          security: [{ bearerAuth: [] }],
          responses: { '201': { description: '{ saved, offerId }' } },
        },
        delete: {
          summary: 'Retire une offre des favoris (?offerId=...)',
          security: [{ bearerAuth: [] }],
          responses: { '200': { description: '{ saved: false, offerId }' } },
        },
      },
      '/api/conversations': {
        get: {
          summary: 'Liste les conversations privées de l’utilisateur (paginées par curseur)',
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: 'cursor', in: 'query', schema: { type: 'integer' } },
            { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 50 } },
          ],
          responses: { '200': { description: '{ conversations, nextCursor, hasMore }' } },
        },
        post: {
          summary: 'Crée ou récupère une conversation pour une offre',
          security: [{ bearerAuth: [] }],
          responses: {
            '201': { description: '{ conversationId }' },
            '403': { description: 'Auto-contact ou utilisateur bloqué' },
            '429': { description: 'Limite horaire dépassée' },
          },
        },
      },
      '/api/conversations/{id}/messages': {
        get: {
          summary: 'Charge les messages d’une conversation',
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'integer' } },
          ],
          responses: { '200': { description: '{ isBlocked, messages }' } },
        },
        post: {
          summary: 'Envoie un message dans une conversation',
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'integer' } },
          ],
          responses: { '201': { description: '{ message }' } },
        },
      },
      '/api/blocks': {
        get: {
          summary: 'Liste les utilisateurs bloqués',
          security: [{ bearerAuth: [] }],
          responses: { '200': { description: '{ blockedUsers }' } },
        },
        post: {
          summary: 'Bloque un utilisateur',
          security: [{ bearerAuth: [] }],
          responses: { '201': { description: '{ blocked: true, blockedId }' } },
        },
        delete: {
          summary: 'Débloque un utilisateur (?blockedId=...)',
          security: [{ bearerAuth: [] }],
          responses: { '200': { description: '{ unblocked: true, blockedId }' } },
        },
      },
      '/api/reports': {
        get: {
          summary: 'Liste les signalements (admin uniquement)',
          security: [{ bearerAuth: [] }],
          responses: {
            '200': { description: '{ reports }' },
            '403': { description: 'Admin requis' },
          },
        },
        post: {
          summary: 'Crée un signalement (offer ou message)',
          security: [{ bearerAuth: [] }],
          responses: { '201': { description: '{ caseReference, report }' } },
        },
        patch: {
          summary: 'Met à jour le statut d’un signalement (admin uniquement)',
          security: [{ bearerAuth: [] }],
          responses: { '200': { description: '{ report }' } },
        },
      },
      '/api/schools': {
        get: {
          summary:
            'Liste les établissements CSSDA classés par catégorie (secondary, cfp, cea, etc.)',
          parameters: [
            {
              name: 'category',
              in: 'query',
              schema: {
                type: 'string',
                enum: ['secondary', 'cfp', 'cea', 'cegep', 'university', 'training_center', 'other'],
              },
            },
            { name: 'locale', in: 'query', schema: { type: 'string', enum: ['fr', 'en'] } },
          ],
          responses: { '200': { description: '{ schools, categories }' } },
        },
        post: {
          summary: 'Désactivé (répertoire limité aux établissements CSSDA)',
          security: [{ bearerAuth: [] }],
          responses: { '403': { description: 'school_creation_disabled' } },
        },
      },
      '/api/schools/verify': {
        post: {
          summary: 'Recherche parmi les établissements CSSDA enregistrés (ajout externe désactivé)',
          responses: {
            '200': { description: 'Établissements CSSDA correspondants' },
            '403': { description: 'school_creation_disabled sur action=register' },
          },
        },
      },
      '/api/routes': {
        get: {
          summary: 'Calcule un itinéraire OSRM + calibration Montréal par coordonnées',
          parameters: [
            { name: 'originLat', in: 'query', required: true, schema: { type: 'number' } },
            { name: 'originLng', in: 'query', required: true, schema: { type: 'number' } },
            { name: 'destLat', in: 'query', required: true, schema: { type: 'number' } },
            { name: 'destLng', in: 'query', required: true, schema: { type: 'number' } },
          ],
          responses: { '200': { description: '{ route }' } },
        },
      },
      '/api/routes/plan': {
        post: {
          summary: 'Calcule un itinéraire par libellés ou coordonnées',
          responses: { '200': { description: '{ route }' } },
        },
      },
      '/api/grounding/school': {
        post: {
          summary: 'Vérifie un établissement manquant via DB + Gemini Grounding',
          responses: { '200': { description: '{ verified, existingMatches, sources }' } },
        },
      },
      '/api/nurturing': {
        get: {
          summary: 'Retourne la séquence d’alertes campus',
          responses: { '200': { description: '{ enrolled, sequence }' } },
        },
        post: {
          summary: 'Inscrit un étudiant aux alertes campus',
          responses: { '201': { description: '{ lead, sequence }' } },
        },
      },
    },
  };
}
