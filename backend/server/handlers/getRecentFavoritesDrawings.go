package handlers

import (
	"net/http"
	"strconv"
	"strings"

	"github.com/BetoDev25/doodle-game/backend/internal/database"
)

func HandlerGetRecentFavoritesDrawings(w http.ResponseWriter, r *http.Request, db *database.Queries) {
	pathParts := strings.Split(r.URL.Path, "/")
	if len(pathParts) < 6 {
		RespondWithError(w, http.StatusBadRequest, "Invalid URL", nil)
		return
	}

	username := pathParts[3]
	pageStr := pathParts[5]

	page, err := strconv.Atoi(pageStr)
	if err != nil || page < 1 {
		page = 1
	}

	const pageSize = 20

	// Total count first, so we can clamp the page
	totalFavorites, err := db.GetTotalDrawingFavoritesByUsername(r.Context(), username)
	if err != nil {
		RespondWithError(w, http.StatusInternalServerError, "Could not get count", err)
		return
	}

	totalPages := int((totalFavorites + int64(pageSize) - 1) / int64(pageSize))

	if page > totalPages && totalPages > 0 {
		page = totalPages
	}
	if page < 1 {
		page = 1
	}

	offset := (page - 1) * pageSize

	favorites, err := db.GetMostRecentDrawingFavoritesByUsername(r.Context(), database.GetMostRecentDrawingFavoritesByUsernameParams{
		Username: username,
		Limit:    int32(pageSize),
		Offset:   int32(offset),
	})
	if err != nil {
		RespondWithError(w, http.StatusInternalServerError, "Could not get favorites", err)
		return
	}

	RespondWithJSON(w, http.StatusOK, map[string]interface{}{
		"username":     username,
		"favorites":    favorites,
		"current_page": page,
		"total_pages":  totalPages,
		"total_items":  totalFavorites,
	})
}
