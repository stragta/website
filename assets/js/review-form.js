const REVIEW_ENDPOINT = 'https://script.google.com/macros/s/AKfycbwv-eill_3G67-Co1B_-GDFoZF4D8M5VWAhEudnBE0Ft1QKjIRlSHUVtqgau2Vftjmq/exec';

const reviewForm = document.getElementById('review-form');
const reviewStatus = document.getElementById('review-status');
const rating = reviewForm.elements.rating;
const stars = reviewForm.querySelector('.rating-stars');
const reviewButton = reviewForm.querySelector('[type="submit"]');

function resetReviewTimer() {
  reviewForm.elements.form_started_at.value = String(Date.now());
}

function updateReviewStars() {
  stars.style.setProperty('--rating-fill', Number(rating.value) * 20 + '%');
}

resetReviewTimer();
rating.addEventListener('change', updateReviewStars);
if (REVIEW_ENDPOINT) {
  reviewStatus.textContent = '';
  reviewButton.disabled = false;
}

reviewForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!REVIEW_ENDPOINT) return;

  const data = new FormData(reviewForm);
  if (Date.now() - Number(data.get('form_started_at')) < 2500) {
    reviewStatus.className = 'form-error';
    reviewStatus.textContent = 'Espera un momento y vuelve a intentarlo.';
    return;
  }

  reviewButton.disabled = true;
  reviewStatus.className = '';
  reviewStatus.textContent = 'Enviando reseña…';

  try {
    const response = await fetch(REVIEW_ENDPOINT, { method: 'POST', body: data });
    const result = await response.json();
    if (!response.ok || result.reviewSaved !== true) throw new Error('Review not saved');

    reviewForm.reset();
    updateReviewStars();
    resetReviewTimer();
    reviewStatus.className = 'form-success';
    reviewStatus.textContent = 'Gracias. Tu reseña se ha guardado.';
  } catch {
    reviewStatus.className = 'form-error';
    reviewStatus.textContent = 'No pudimos confirmar el envío. Vuelve a intentarlo.';
  } finally {
    reviewButton.disabled = false;
  }
});
