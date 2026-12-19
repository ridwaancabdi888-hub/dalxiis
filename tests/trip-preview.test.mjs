import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { createTripPreview, flagBlankRequiredFields, formatTripPreview } = require('../trip-preview.js');

function createTarget() {
    const listeners = new Map();
    return {
        listeners,
        addEventListener(type, handler) { listeners.set(type, handler); },
        removeEventListener(type) { listeners.delete(type); },
        dispatch(type, event = {}) { listeners.get(type)?.(event); },
    };
}

function createFixture({ valid = true } = {}) {
    const nameField = { focusCount: 0, focus() { this.focusCount += 1; } };
    const form = {
        ...createTarget(),
        resetCount: 0,
        reportValidity: () => valid,
        reset() { this.resetCount += 1; },
        elements: { namedItem: (name) => (name === 'name' ? nameField : null) },
    };
    const preview = { hidden: true, focusCount: 0, focus() { this.focusCount += 1; } };
    const previewText = { textContent: '' };
    const statusText = { textContent: '' };
    const clearButton = createTarget();
    const controller = createTripPreview({
        form,
        preview,
        previewText,
        statusText,
        clearButton,
        getValues: () => ({
            name: ' Amina Ali ',
            email: 'amina@example.com',
            destination: 'Berbera',
            message: 'Beach and history',
        }),
    });
    return { clearButton, controller, form, nameField, preview, previewText, statusText };
}

test('formats supplied fields in a readable order and omits blanks', () => {
    assert.equal(
        formatTripPreview({ name: ' Amina ', email: '', destination: 'Berbera' }),
        'Full name: Amina\nDestination: Berbera',
    );
});

test('keeps user-entered markup as plain preview text', () => {
    assert.equal(
        formatTripPreview({ name: '<img src=x onerror=alert(1)>', message: 'A & B' }),
        'Full name: <img src=x onerror=alert(1)>\nTrip interests: A & B',
    );
});

test('submission creates a local preview without resetting the form', () => {
    const { form, preview, previewText, statusText } = createFixture();
    let prevented = 0;

    form.dispatch('submit', { preventDefault: () => prevented += 1 });

    assert.equal(prevented, 1);
    assert.equal(form.resetCount, 0);
    assert.equal(preview.hidden, false);
    assert.equal(preview.focusCount, 1);
    assert.match(previewText.textContent, /Destination: Berbera/);
    assert.match(statusText.textContent, /Nothing was sent or stored/);
});

test('invalid forms do not reveal a preview', () => {
    const { form, preview } = createFixture({ valid: false });
    form.dispatch('submit', { preventDefault() {} });

    assert.equal(preview.hidden, true);
    assert.equal(preview.focusCount, 0);
});

test('editing the form hides a stale preview and asks for a fresh review', () => {
    const { form, preview, previewText, statusText } = createFixture();
    form.dispatch('submit', { preventDefault() {} });

    form.dispatch('input');

    assert.equal(preview.hidden, true);
    assert.equal(previewText.textContent, '');
    assert.match(statusText.textContent, /details changed/i);
    assert.match(statusText.textContent, /Preview again/i);
});

test('programmatic destination changes can invalidate an existing preview', () => {
    const { controller, form, preview, previewText, statusText } = createFixture();
    form.dispatch('submit', { preventDefault() {} });

    controller.invalidate();

    assert.equal(preview.hidden, true);
    assert.equal(previewText.textContent, '');
    assert.match(statusText.textContent, /latest information/i);
});

test('editing before a preview exists leaves the current status unchanged', () => {
    const { form, preview, statusText } = createFixture();
    statusText.textContent = 'Demo only: no message will be sent or stored.';

    form.dispatch('input');

    assert.equal(preview.hidden, true);
    assert.equal(statusText.textContent, 'Demo only: no message will be sent or stored.');
});

test('Start Over clears the preview, resets fields and restores focus', () => {
    const { clearButton, form, nameField, preview, previewText, statusText } = createFixture();
    form.dispatch('submit', { preventDefault() {} });

    clearButton.dispatch('click');

    assert.equal(form.resetCount, 1);
    assert.equal(preview.hidden, true);
    assert.equal(previewText.textContent, '');
    assert.equal(nameField.focusCount, 1);
    assert.match(statusText.textContent, /Preview cleared/);
});

test('cleanup removes form and button listeners', () => {
    const { clearButton, controller, form } = createFixture();
    controller.destroy();

    assert.equal(form.listeners.size, 0);
    assert.equal(clearButton.listeners.size, 0);
});

function createField({ tagName = 'INPUT', type = 'text', required = true, value = '' } = {}) {
    return {
        tagName,
        type,
        required,
        value,
        validationMessage: '',
        setCustomValidity(message) { this.validationMessage = message; },
    };
}

test('required text fields holding only spaces are flagged as invalid', () => {
    const name = createField({ value: '   ' });
    const message = createField({ tagName: 'TEXTAREA', type: 'textarea', required: false, value: '  ' });
    const email = createField({ type: 'email', value: '' });

    flagBlankRequiredFields({ elements: [name, message, email] });

    assert.equal(name.validationMessage, 'Please enter more than spaces.');
    assert.equal(message.validationMessage, '');
    assert.equal(email.validationMessage, '');
});

test('a real value clears an earlier blank-field flag', () => {
    const name = createField({ value: '  ' });
    flagBlankRequiredFields({ elements: [name] });

    name.value = ' Amina ';
    flagBlankRequiredFields({ elements: [name] });

    assert.equal(name.validationMessage, '');
});

test('a spaces-only name blocks the preview, and typing lifts the flag', () => {
    const name = createField({ value: '   ' });
    const form = {
        ...createTarget(),
        elements: Object.assign([name], { namedItem: () => name }),
        reportValidity() { return name.validationMessage === ''; },
        reset() {},
    };
    const preview = { hidden: true, focus() {} };
    createTripPreview({
        form,
        preview,
        previewText: { textContent: '' },
        statusText: { textContent: '' },
        clearButton: createTarget(),
        getValues: () => ({ name: name.value }),
    });

    form.dispatch('submit', { preventDefault() {} });
    assert.equal(preview.hidden, true);
    assert.equal(name.validationMessage, 'Please enter more than spaces.');

    name.value = 'Amina';
    form.dispatch('input', { target: name });
    assert.equal(name.validationMessage, '');

    form.dispatch('submit', { preventDefault() {} });
    assert.equal(preview.hidden, false);
});
