"""Regression tests for issue #458 — django-modelcluster's ``ParentalKey`` and
``ParentalManyToManyField`` (used throughout Wagtail) were skipped.

Both are thin subclasses of Django's ``ForeignKey`` and ``ManyToManyField``,
so they are reported as the Django field they subclass, like the django-mptt
Tree* fields. Mirrored by test/modelcluster-fields.test.js.
"""

from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

from orm_lens.models import cascade_preview
from orm_lens.parser import DEFAULT_EXCLUDES, parse_models_file, scan_workspace

SOURCE = (
    "from django.db import models\n"
    "from modelcluster.fields import ParentalKey, ParentalManyToManyField\n\n\n"
    "class Tag(models.Model):\n"
    "    name = models.TextField()\n\n\n"
    "class Page(models.Model):\n"
    "    title = models.TextField()\n"
    "    tags = ParentalManyToManyField(Tag, blank=True)\n\n\n"
    "class RelatedLink(models.Model):\n"
    "    page = ParentalKey(Page, on_delete=models.CASCADE, related_name='links')\n\n\n"
    "class Note(models.Model):\n"
    "    page = ParentalKey(Page, related_name='notes')\n"
)


class ParentalFieldTest(unittest.TestCase):
    def test_parental_fields_are_relations(self) -> None:
        models_ = {m.name: m for m in parse_models_file("shop/models.py", SOURCE)}

        tags = models_["Page"].fields[1]
        self.assertEqual(tags.name, "tags")
        self.assertEqual(tags.type, "ParentalManyToManyField")
        self.assertTrue(tags.is_relation)
        self.assertEqual(tags.relation_kind, "ManyToManyField")
        self.assertEqual(tags.related_model, "Tag")

        page = models_["RelatedLink"].fields[0]
        self.assertEqual(page.name, "page")
        self.assertEqual(page.type, "ParentalKey")
        self.assertTrue(page.is_relation)
        self.assertEqual(page.relation_kind, "ForeignKey")
        self.assertEqual(page.related_model, "Page")
        self.assertEqual(page.on_delete, "CASCADE")
        self.assertEqual(page.related_name, "links")

        note = models_["Note"].fields[0]
        self.assertEqual(note.type, "ParentalKey")
        self.assertEqual(note.on_delete, "CASCADE")

    def test_cascade_lists_parental_key_children(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            shop = Path(tmp) / "shop"
            shop.mkdir()
            (shop / "models.py").write_text(SOURCE, encoding="utf-8")
            out = cascade_preview(scan_workspace(tmp, DEFAULT_EXCLUDES), "shop.Page")
        self.assertEqual(
            [e["model"] for e in out["cascade_kills"]],
            ["shop.RelatedLink", "shop.Note"],
        )


if __name__ == "__main__":
    unittest.main()
