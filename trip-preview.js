(function (root, factory) {
    const api = factory();

    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }

    root.DalxiisTripPreview = api;
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    const fields = [
        ['name', 'Full name'],
        ['email', 'Email'],
        ['destination', 'Destination'],
        ['message', 'Trip interests'],
    ];

    const blankMessage = 'Please enter more than spaces.';

    function isTextEntry(element) {
        if (!element || typeof element.setCustomValidity !== 'function') return false;
        const tag = String(element.tagName || '').toUpperCase();
        return tag === 'TEXTAREA' || (tag === 'INPUT' && String(element.type || 'text').toLowerCase() === 'text');
    }

    // A required text field holding only spaces passes the browser's own
    // `required` check, so flag it before asking the form to validate.
    function flagBlankRequiredFields(form) {
        Array.from(form.elements || []).forEach((element) => {
            if (!element.required || !isTextEntry(element)) return;
            const isBlank = String(element.value ?? '').trim() === '';
            element.setCustomValidity(isBlank ? blankMessage : '');
        });
    }

    function formatTripPreview(values) {
        return fields.flatMap(([key, label]) => {
            const value = String(values[key] ?? '').trim();
            return value ? [`${label}: ${value}`] : [];
        }).join('\n');
    }

    function createTripPreview(options) {
        const {
            form,
            preview,
            previewText,
            statusText,
            clearButton,
            getValues = () => Object.fromEntries(new FormData(form).entries()),
        } = options;

        if (!form || !preview || !previewText || !statusText || !clearButton) return null;

        function invalidate() {
            if (preview.hidden) return;

            preview.hidden = true;
            previewText.textContent = '';
            statusText.textContent = 'Trip details changed. Preview again to review the latest information.';
        }

        function onSubmit(event) {
            event.preventDefault();
            flagBlankRequiredFields(form);
            if (!form.reportValidity()) return;

            previewText.textContent = formatTripPreview(getValues());
            preview.hidden = false;
            statusText.textContent = 'Trip idea preview ready. Nothing was sent or stored.';
            preview.focus();
        }

        function onClear() {
            form.reset();
            preview.hidden = true;
            previewText.textContent = '';
            statusText.textContent = 'Preview cleared. Nothing was sent or stored.';
            form.elements.namedItem('name')?.focus();
        }

        function onInput(event) {
            const field = event && event.target;
            if (isTextEntry(field) && field.validationMessage === blankMessage) {
                field.setCustomValidity('');
            }
            invalidate();
        }

        form.addEventListener('submit', onSubmit);
        form.addEventListener('input', onInput);
        clearButton.addEventListener('click', onClear);

        return {
            invalidate,
            destroy() {
                form.removeEventListener('submit', onSubmit);
                form.removeEventListener('input', onInput);
                clearButton.removeEventListener('click', onClear);
            },
        };
    }

    return { createTripPreview, flagBlankRequiredFields, formatTripPreview };
}));
