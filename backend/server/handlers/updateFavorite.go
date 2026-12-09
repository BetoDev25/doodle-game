package handlers

import (
	"database/sql"
	"net/http"
	"strings"

	"github.com/BetoDev25/doodle-game/backend/internal/cookies"
	"github.com/BetoDev25/doodle-game/backend/internal/database"
	"github.com/google/uuid"
)

func HandlerUpdateFavorite(w http.ResponseWriter, r *http.Request, db *database.Queries) {
	sessionToken, err := cookies.Read(r, "session_token")
	if err != nil {
		RespondWithError(w, http.StatusUnauthorized, "Not authenticated", err)
		return
	}

	user, err := db.GetUserByCookie(r.Context(), sessionToken)
	if err != nil {
		RespondWithError(w, http.StatusUnauthorized, "Invalid or expired session", err)
		return
	}

	// Parse URL: /api/favorites/{isFavorite}/{matchID}
	pathParts := strings.Split(r.URL.Path, "/")
	if len(pathParts) < 6 {
		RespondWithError(w, http.StatusBadRequest, "Invalid URL format. Use /api/favorites/{true|false}/{offline/online}/{matchID}", nil)
		return
	}

	isFavorite := pathParts[3] == "true"
	isOnline := pathParts[4]
	idStr := pathParts[5]

	id, err := uuid.Parse(idStr)
	if err != nil {
		RespondWithError(w, http.StatusBadRequest, "Invalid ID", err)
		return
	}
	var drawingID uuid.UUID
	var matchID uuid.UUID
	isDrawing := false
	isMatch := false

	if isOnline == "online" {
		drawingID = uuid.Nil
		matchID = id
		isMatch = true
	} else if isOnline == "offline" {
		drawingID = id
		matchID = uuid.Nil
		isDrawing = true
	} else {
		RespondWithError(w, http.StatusBadRequest, "Invalid type; use online or offline", nil)
		return
	}

	if isFavorite {
		// Add favorite
		rows, err := db.AddFavorite(r.Context(), database.AddFavoriteParams{
			UserID: uuid.NullUUID{
				UUID:  user.ID,
				Valid: true,
			},
			MatchID: uuid.NullUUID{
				UUID:  matchID,
				Valid: isMatch,
			},
			DrawingID: uuid.NullUUID{
				UUID:  drawingID,
				Valid: isDrawing,
			},
		})
		if err != nil {
			RespondWithError(w, http.StatusInternalServerError, "Could not add favorite", err)
			return
		}
		if rows == 0 {
			RespondWithJSON(w, http.StatusOK, map[string]string{"message": "Already favorited"})
			return
		}

		if isMatch {
			err = db.UpdateMatchFavoritesCount(r.Context(), database.UpdateMatchFavoritesCountParams{
				FavoritesCount: sql.NullInt32{Int32: 1, Valid: true},
				ID:             matchID,
			})
		} else {
			err = db.UpdateDrawingFavoritesCount(r.Context(), database.UpdateDrawingFavoritesCountParams{
				FavoritesCount: 1,
				ID:             drawingID,
			})
		}
		if err != nil {
			RespondWithError(w, http.StatusInternalServerError, "Could not update favorite count", err)
			return
		}

		RespondWithJSON(w, http.StatusOK, map[string]string{
			"message": "Favorite added",
		})
	} else {
		// Remove favorite
		var rows int64
		if isMatch {
			rows, err = db.RemoveMatchFavorite(r.Context(), database.RemoveMatchFavoriteParams{
				UserID: uuid.NullUUID{
					UUID:  user.ID,
					Valid: true,
				},
				MatchID: uuid.NullUUID{
					UUID:  matchID,
					Valid: true,
				},
			})
		} else {
			rows, err = db.RemoveDrawingFavorite(r.Context(), database.RemoveDrawingFavoriteParams{
				UserID: uuid.NullUUID{
					UUID:  user.ID,
					Valid: true,
				},
				DrawingID: uuid.NullUUID{
					UUID:  drawingID,
					Valid: true,
				},
			})
		}
		if err != nil {
			RespondWithError(w, http.StatusInternalServerError, "Could not remove favorite", err)
			return
		}
		if rows == 0 {
			RespondWithJSON(w, http.StatusOK, map[string]string{"message": "Not favorited"})
			return
		}

		if isMatch {
			err = db.UpdateMatchFavoritesCount(r.Context(), database.UpdateMatchFavoritesCountParams{
				FavoritesCount: sql.NullInt32{Int32: -1, Valid: true},
				ID:             matchID,
			})
		} else {
			err = db.UpdateDrawingFavoritesCount(r.Context(), database.UpdateDrawingFavoritesCountParams{
				FavoritesCount: -1,
				ID:             drawingID,
			})
		}
		if err != nil {
			RespondWithError(w, http.StatusInternalServerError, "Could not update favorite count", err)
			return
		}

		RespondWithJSON(w, http.StatusOK, map[string]string{
			"message": "Favorite removed",
		})
	}
}
