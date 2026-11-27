const {
  automation_es_translations,
} = require('../../src/i18n/automation-dicc-es');
const {
  automation_en_translations,
} = require('../../src/i18n/automation-dicc-en');

require('angular/angular');
const angular = window.angular;
require('angular-mocks');
require('angular-translate');

angular.module('dopplerApp', []);
angular.module('dopplerApp.automation.editor', ['dopplerApp']);
require('../../src/constants');
require('../../src/services/automation/editor/utils');
require('../../src/services/automation/editor/components/BaseComponent');
require('../../src/services/automation/editor/components/initialConditions/BaseInitialConditionComponent');
require('../../src/services/automation/editor/components/initialConditions/DynamicContentCondition');
require('../../src/services/automation/editor/optionsListDataservice');
require('../../src/services/automation/editor/automationDataservice');
require('../../src/services/automation/editor/changesManager');
require('../../src/directives/automation/editor/panel/initialConditions/dpEditorPanelDynamicContentCondition');

const visitedDelays = [
  [60, '1 hora', '1 hour'],
  [180, '3 horas', '3 hours'],
  [360, '6 horas', '6 hours'],
  [720, '12 horas', '12 hours'],
  [1440, '24 horas', '24 hours'],
  [2880, '48 horas', '48 hours'],
  [4320, '72 horas', '72 hours'],
];

describe.each(['es', 'en'])('dynamic content delays (%s)', (language) => {
  let injector;
  let scope;
  let component;
  let changesManager;
  let dataservice;
  let httpBackend;
  let options;
  let DynamicContentCondition;
  let rootScope;

  beforeEach(() => {
    // Keep unrelated editor services outside this suite. Models, options,
    // panel selection, history, translations and HTTP serialization are real.
    const automation = {
      getProductStoresList: () => [{ value: 3 }],
      domainHaveErrors: () => false,
      getComponentByUid: (uid) => {
        expect(uid).toBe(component.uid);
        return component;
      },
      checkCompleted: jest.fn(),
    };
    injector = angular.injector([
      'ng',
      'ngMock',
      'pascalprecht.translate',
      'dopplerApp.automation.editor',
      ($provide, $translateProvider) => {
        $translateProvider.translations('es', automation_es_translations);
        $translateProvider.translations('en', automation_en_translations);
        $translateProvider.preferredLanguage(language);
        $translateProvider.useSanitizeValueStrategy('escape');
        $provide.value('automation', automation);
        $provide.value('conditionsDataservice', {});
        $provide.value('selectedElementsService', {
          getSelectedComponent: () => component,
          scrollIntoProperty: jest.fn(),
        });
        $provide.value('warningsStepsService', { checkWarningStep: jest.fn() });
        $provide.value('goToService', {});
      },
    ]);
    rootScope = injector.get('$rootScope');
    DynamicContentCondition = injector.get('DynamicContentCondition');
    changesManager = injector.get('changesManager');
    dataservice = injector.get('automationDataservice');
    httpBackend = injector.get('$httpBackend');
    options = injector.get('optionsListDataservice');
  });

  afterEach(() => {
    httpBackend.verifyNoOutstandingExpectation();
    httpBackend.verifyNoOutstandingRequest();
    injector.get('$window').onbeforeunload = null;
    if (scope) {
      scope.$destroy();
      scope = null;
    }
    rootScope.$destroy();
  });

  function openPanel(automationType = 'visited_products', minutes) {
    const data = {
      type: 'dynamic_content',
      automationType,
      idThirdPartyApp: 3,
      eventWaitMinutes: 10080,
      availableStock: true,
    };
    if (minutes !== undefined) {
      data.eventIntervalMinutes = minutes;
    }
    component = new DynamicContentCondition(data);
    scope = rootScope.$new();
    scope.selectedComponent = component;
    injector
      .get('dpEditorPanelDynamicContentConditionDirective')[0]
      .link(scope);
  }

  function automationModel() {
    return {
      id: 123,
      type: 'automation',
      automationType: component.automationType,
      initialCondition: component,
      children: [],
    };
  }

  function expectDelay(minutes, label) {
    expect(component.eventIntervalMinutes).toBe(minutes);
    expect(component.eventIntervalMinutesLabel).toBe(label);
  }

  it('offers only the seven intended sending delays, keeping the 24-hour default', () => {
    openPanel();
    expect(scope.productsStoreTimeOptions).toEqual(
      visitedDelays.map(([value, es, en]) => ({
        value,
        label: language === 'es' ? es : en,
      }))
    );
    expectDelay(1440, language === 'es' ? '24 horas' : '24 hours');
    expect(
      scope.productsStoreWaitOptions.map((option) => option.value)
    ).toEqual([10080, 20160, 30240]);
  });

  it.each(visitedDelays)(
    'selects and posts %i minutes, then reloads its value and translated label',
    (minutes, es, en) => {
      openPanel();
      const label = language === 'es' ? es : en;
      const option = scope.productsStoreTimeOptions.find(
        (item) => item.value === minutes
      );
      scope.onProductStoreTimePassedChange(option);
      expectDelay(minutes, label);

      let savedModel;
      httpBackend
        .expectPOST('/Automation/Automation/SaveAutomationModel', (body) => {
          savedModel = JSON.parse(body);
          expect(savedModel.initialCondition.eventIntervalMinutes).toBe(
            minutes
          );
          expect(savedModel.initialCondition.idDynamicAction).toBe(1);
          expect(savedModel.initialCondition.eventWaitMinutes).toBe(10080);
          expect(savedModel.initialCondition.availableStock).toBe(true);
          return true;
        })
        .respond(200, { id: 123 });
      dataservice.saveChanges(automationModel());
      httpBackend.flush();

      // Labels are derived UI data: do not rely on the backend returning them.
      delete savedModel.initialCondition.eventIntervalMinutesLabel;
      httpBackend
        .expectGET(
          '/Automation/Automation/GetAutomationModel?idScheduledTask=123'
        )
        .respond(200, savedModel);
      dataservice.getAutomation(123).then((response) => {
        component = new DynamicContentCondition({
          ...response.data.initialCondition,
          automationType: response.data.automationType,
        });
      });
      httpBackend.flush();
      expectDelay(minutes, label);
    }
  );

  it.each(visitedDelays.filter(([minutes]) => minutes !== 2880))(
    'undoes and redoes a change from 48 hours to %i minutes in one step',
    (minutes, es, en) => {
      openPanel('visited_products', 2880);
      const label = language === 'es' ? es : en;
      scope.onProductStoreTimePassedChange(
        scope.productsStoreTimeOptions.find((item) => item.value === minutes)
      );
      expectDelay(minutes, label);
      expect(changesManager.getUnsavedChanges()).toBe(true);

      changesManager.undo();
      expectDelay(2880, language === 'es' ? '48 horas' : '48 hours');
      expect(changesManager.canUndo()).toBe(false);
      expect(changesManager.canRedo()).toBe(true);

      changesManager.redo();
      expectDelay(minutes, label);
      expect(changesManager.canRedo()).toBe(false);
    }
  );

  it('restores each delay and label across multiple undo and redo steps', () => {
    openPanel();
    const values = [60, 720, 2880];
    const select = (value) =>
      scope.productsStoreTimeOptions.find((option) => option.value === value);
    values.forEach((value) =>
      scope.onProductStoreTimePassedChange(select(value))
    );

    [720, 60, 1440].forEach((value) => {
      changesManager.undo();
      expectDelay(value, select(value).label);
    });
    expect(changesManager.canUndo()).toBe(false);

    values.forEach((value) => {
      changesManager.redo();
      expectDelay(value, select(value).label);
    });
    expect(changesManager.canRedo()).toBe(false);
  });

  it('preserves the MercadoShops restriction for abandoned carts', () => {
    openPanel('abandoned_cart');
    component.setData({
      idThirdPartyApp: injector.get('INTEGRATION_CODES').MERCADOSHOPS,
    });
    injector
      .get('dpEditorPanelDynamicContentConditionDirective')[0]
      .link(scope);
    expect(
      scope.productsStoreTimeOptions.map((option) => option.value)
    ).toEqual([360, 1440]);
    expect(
      options.getAbandonedCartTimeOptions().map((option) => option.value)
    ).toEqual([120, 360, 1440]);
  });

  it.each([
    ['abandoned_cart', [120, 360, 1440]],
    ['pending_order', [120, 360, 1440, 2880]],
  ])('preserves %s sending options and its 6-hour default', (type, values) => {
    openPanel(type);
    expect(
      scope.productsStoreTimeOptions.map((option) => option.value)
    ).toEqual(values);
    expectDelay(360, language === 'es' ? '6 horas' : '6 hours');
    const lastOption = scope.productsStoreTimeOptions.slice(-1)[0];
    scope.onProductStoreTimePassedChange(lastOption);
    expectDelay(lastOption.value, lastOption.label);
    changesManager.undo();
    expectDelay(360, language === 'es' ? '6 horas' : '6 hours');
    changesManager.redo();
    expectDelay(lastOption.value, lastOption.label);
  });
});
