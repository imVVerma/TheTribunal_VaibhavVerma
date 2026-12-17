"""Server-controlled model catalogue routes."""

from fastapi import APIRouter

from app.schemas.session import ModelCatalogueOut
from app.services.model_catalogue import build_catalogue_response

router = APIRouter(prefix="/api/models", tags=["models"])


@router.get("", response_model=ModelCatalogueOut)
def list_models() -> ModelCatalogueOut:
    """List server-approved models and Multi-Model Room availability."""
    return build_catalogue_response()
