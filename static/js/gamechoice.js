document.addEventListener('DOMContentLoaded', async () => {
    console.log('true');
    if (sessionStorage.getItem('justFinishedSketch') === 'true') {
        console.log("justFinishedSketch is true.");
        sessionStorage.setItem('justFinishedSketch', 'false');
        showToast('Sketch successfully submitted!');
    } else { console.log("justFinishedSketch else condition"); }
    if (sessionStorage.getItem('justFinishedDrawing') === 'true') {
        sessionStorage.setItem('justFinishedDrawing', 'false');
        showToast('You finished someone\'s drawing!');
    }
});