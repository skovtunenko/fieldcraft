"""Exceptions of the feeds service."""


class FeedsError(Exception):
    """Base class of the domain failures of the feeds service."""


class SourceUnavailableError(FeedsError):
    """The source did not answer; the next poll asks again."""


class PublishError(FeedsError):
    """The sink did not accept an item; the next poll publishes it again."""


class NotImplementedYetError(NotImplementedError):
    """Marks behavior that is designed but not written yet.

    The team raises it from every planned body, so that a search finds each
    one before a release.
    """
