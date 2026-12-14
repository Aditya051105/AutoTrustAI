def resolve_media_url(file_field, request=None):
    """Return an absolute URL for a Django FileField/ImageField when present."""
    if not file_field:
        return None
    url = file_field.url
    if request is not None:
        return request.build_absolute_uri(url)
    if url.startswith('http'):
        return url
    return f"http://localhost:8000{url}"
