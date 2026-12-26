class ImportFailed(Exception):
    """An import error with a code that the app turns into a Hebrew message."""

    def __init__(self, code: str, status: int = 400):
        super().__init__(code)
        self.code = code
        self.status = status
