document.querySelectorAll('.sources details.platform').forEach((details) => {
  details.addEventListener('toggle', () => {
    let row = details.closest('tr').nextElementSibling;
    while (row?.classList.contains('campaign')) {
      row.hidden = !details.open;
      row = row.nextElementSibling;
    }
  });
});
