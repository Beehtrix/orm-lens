const assert = require('node:assert/strict');
const Module = require('node:module');
const test = require('node:test');

const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === 'vscode') return {};
  return originalLoad.call(this, request, parent, isMain);
};

const { parseModelsFile } = require('../out/parser');

test.after(() => {
  Module._load = originalLoad;
});

// Mirrors ThirdPartyFieldClassesTest in
// cli/tests/test_aliased_module_and_third_party_fields.py (issue #377).

test('field classes from third-party packages are fields', () => {
  const [event] = parseModelsFile('/project/events/models.py', `
from django.db import models
from i18nfield.fields import I18nCharField, I18nTextField
from phonenumber_field.modelfields import PhoneNumberField
from django_countries.fields import CountryField
from pgvector.django import HalfVectorField, SparseVectorField, VectorField

class Event(models.Model):
    name = I18nCharField(max_length=200)
    about = I18nTextField(blank=True)
    phone = PhoneNumberField(blank=True)
    country = CountryField()
    embedding = VectorField(dimensions=3)
    half = HalfVectorField(dimensions=3)
    sparse = SparseVectorField(dimensions=3)
`);

  assert.deepEqual(
    event.fields.map((f) => [f.name, f.type, f.isRelation]),
    [
      ['name', 'I18nCharField', false],
      ['about', 'I18nTextField', false],
      ['phone', 'PhoneNumberField', false],
      ['country', 'CountryField', false],
      ['embedding', 'VectorField', false],
      ['half', 'HalfVectorField', false],
      ['sparse', 'SparseVectorField', false],
    ],
  );
});

test('SortedManyToManyField is a many-to-many relation', () => {
  const models = parseModelsFile('/project/shop/models.py', `
from django.db import models
from sortedm2m.fields import SortedManyToManyField

class Template(models.Model):
    name = models.CharField(max_length=200)

class Config(models.Model):
    templates = SortedManyToManyField(Template, blank=True, related_name='configs')
`);
  const config = models.find((m) => m.name === 'Config');

  assert.deepEqual(config.fields.map((f) => f.name), ['templates']);
  const [templates] = config.fields;
  assert.equal(templates.isRelation, true);
  assert.equal(templates.relationKind, 'ManyToManyField');
  assert.equal(templates.relatedModel, 'Template');
  assert.equal(templates.relatedName, 'configs');
  assert.ok(!templates.onDelete);
});

test('AutoOneToOneField is a one-to-one relation', () => {
  const models = parseModelsFile('/project/shop/models.py', `
from annoying.fields import AutoOneToOneField
from django.db import models

class Customer(models.Model):
    name = models.TextField()

class Settings(models.Model):
    customer = AutoOneToOneField(
        Customer, on_delete=models.CASCADE, primary_key=True, related_name='settings'
    )
`);
  const settings = models.find((m) => m.name === 'Settings');

  assert.deepEqual(settings.fields.map((f) => f.name), ['customer']);
  const [customer] = settings.fields;
  assert.equal(customer.isRelation, true);
  assert.equal(customer.relationKind, 'OneToOneField');
  assert.equal(customer.relatedModel, 'Customer');
  assert.equal(customer.relatedName, 'settings');
  assert.equal(customer.onDelete, 'CASCADE');
});
